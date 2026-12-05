<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class OtpRecoveryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
        config(['smartstop.otp_secret'=>'otp-regression-secret','smartstop.otp_mode'=>'email']);
    }

    private function account(string $role='penumpang', array $extra=[]): User
    {
        return User::create([...['name'=>'Akun Uji','email'=>uniqid().'@example.test','password_hash'=>'Password123!','role'=>$role,'category'=>'umum','status'=>'menunggu_verifikasi'],...$extra]);
    }

    private function sessionFor(User $user): void
    {
        $token=bin2hex(random_bytes(20));
        DB::table('auth_sessions')->insert(['user_id'=>$user->id,'token_hash'=>hash('sha256',$token),'expires_at'=>now()->addHour()]);
        $this->withUnencryptedCookie('smartstop_session',$token)->withCredentials();
    }

    public function test_email_failure_still_redirects_new_account_to_verification_and_resend_can_recover(): void
    {
        Mail::shouldReceive('raw')->once()->andThrow(new \RuntimeException('SMTP offline'));
        $this->post('/akun/register',['name'=>'Pendaftar','email'=>'recovery@example.test','password'=>'Password123!','category'=>'umum'])
            ->assertRedirect('/verifikasi-email')->assertSessionHas('auth.pending_email','recovery@example.test')->assertSessionHas('notice');
        $this->assertDatabaseHas('users',['email'=>'recovery@example.test','status'=>'menunggu_verifikasi']);
        $this->post('/akun/register',['name'=>'Pendaftar','email'=>'recovery@example.test','password'=>'Password123!','category'=>'umum'])->assertRedirect('/verifikasi-email');
        $this->assertDatabaseCount('users',1);
        $this->get('/verifikasi-email')->assertOk()->assertSee('Kirim ulang OTP ke email');
        Mail::shouldReceive('raw')->once()->andThrow(new \RuntimeException('SMTP still offline'));
        $this->from('/daftar')->post('/akun/resend',['email'=>'recovery@example.test'])->assertRedirect('/verifikasi-email')->assertSessionHasErrors('form');
        $otp=null;
        Mail::shouldReceive('raw')->once()->withArgs(function($body,$callback)use(&$otp){preg_match('/\b(\d{6})\b/',$body,$m);$otp=$m[1];return true;});
        $this->post('/akun/resend',['email'=>'recovery@example.test'])->assertRedirect('/verifikasi-email');
        $this->post('/akun/verify',['email'=>'recovery@example.test','otp'=>$otp])->assertRedirect('/masuk');
        $this->post('/akun/login',['email'=>'recovery@example.test','password'=>'Password123!','category'=>'umum'])->assertRedirect('/');
    }

    public function test_general_account_can_resend_repeatedly_and_only_latest_code_works(): void
    {
        $user=$this->account();$codes=[];
        Mail::shouldReceive('raw')->times(3)->withArgs(function($body,$callback)use(&$codes){preg_match('/\b(\d{6})\b/',$body,$m);$codes[]=$m[1];return true;});
        $this->postJson('/api/auth/resend-verification',['email'=>$user->email])->assertOk();
        $this->postJson('/api/auth/resend-verification',['email'=>$user->email])->assertStatus(429)->assertHeader('Retry-After','60');
        for($i=0;$i<2;$i++){$this->travel(61)->seconds();$this->postJson('/api/auth/resend-verification',['email'=>$user->email])->assertOk();}
        $this->postJson('/api/auth/verify-email',['email'=>$user->email,'otp'=>$codes[0]])->assertStatus(400);
        $this->postJson('/api/auth/verify-email',['email'=>$user->email,'otp'=>$codes[2]])->assertOk();
        $this->postJson('/api/auth/verify-email',['email'=>$user->email,'otp'=>$codes[2]])->assertStatus(400);
        $this->postJson('/api/auth/login',['email'=>$user->email,'password'=>'Password123!','category'=>'umum'])->assertOk();
    }

    public function test_admin_can_verify_email_without_approving_student_card_and_non_admin_is_denied(): void
    {
        $student=$this->account('penumpang',['registration_category'=>'pelajar']);
        $admin=$this->account('admin',['status'=>'aktif','email_verified_at'=>now()]);
        $url='/api/admin/akun/'.$student->id.'/verifikasi-email';
        $this->postJson($url,['reason'=>'Identitas diperiksa langsung'])->assertUnauthorized();
        $this->sessionFor($admin);
        $this->postJson($url,[])->assertUnprocessable();
        $this->postJson($url,['reason'=>'Identitas diperiksa langsung'])->assertOk();
        $this->assertNotNull($student->fresh()->email_verified_at);
        $this->assertSame('umum',$student->fresh()->category);
        $this->postJson('/api/auth/login',['email'=>$student->email,'password'=>'Password123!','category'=>'pelajar'])->assertForbidden();
        $id=DB::table('verifikasi_pendidikan')->insertGetId(['user_id'=>$student->id,'category'=>'pelajar','institution'=>'Sekolah Uji','student_number'=>'QA','document_name'=>'card.pdf','document_mime'=>'application/pdf','document_size'=>4,'document_data'=>'test','status'=>'Menunggu']);
        $this->putJson('/api/admin/verifikasi/'.$id.'/review',['status'=>'Disetujui'])->assertOk();
        $this->postJson('/api/auth/login',['email'=>$student->email,'password'=>'Password123!','category'=>'pelajar'])->assertOk();
        $general=$this->account();
        $this->postJson('/api/admin/akun/'.$general->id.'/verifikasi-email',['reason'=>'Identitas diperiksa langsung'])->assertOk();
        $this->postJson('/api/auth/login',['email'=>$general->email,'password'=>'Password123!','category'=>'umum'])->assertOk();
        $this->sessionFor($general);
        $this->postJson($url,['reason'=>'Bukan admin mencoba verifikasi'])->assertForbidden();
    }

    public function test_manual_verification_cannot_reactivate_disabled_accounts_and_revokes_old_otps(): void
    {
        $admin=$this->account('admin',['status'=>'aktif']);$this->sessionFor($admin);
        $user=$this->account();
        DB::table('email_otps')->insert(['user_id'=>$user->id,'purpose'=>'register','otp_hash'=>str_repeat('0',64),'expires_at'=>now()->addMinutes(5)]);
        $this->postJson('/api/admin/akun/'.$user->id.'/verifikasi-email',['reason'=>'Identitas diperiksa langsung'])->assertOk();
        $this->assertSame(0,DB::table('email_otps')->where('user_id',$user->id)->whereNull('used_at')->count());
        DB::table('users')->where('id',$user->id)->update(['status'=>'nonaktif']);
        $this->postJson('/api/admin/akun/'.$user->id.'/verifikasi-email',['reason'=>'Mencoba mengaktifkan lagi'])->assertConflict();
    }

    public function test_legacy_active_account_with_unverified_email_cannot_bypass_otp_using_an_old_session(): void
    {
        $user=$this->account('penumpang',['status'=>'aktif']);
        $this->post('/akun/login',['email'=>$user->email,'password'=>'Password123!'])->assertRedirect('/verifikasi-email');
        $this->sessionFor($user);
        $this->getJson('/api/penumpang/pesanan')->assertForbidden();
        Mail::shouldReceive('raw')->once();
        $this->postJson('/api/auth/resend-verification',['email'=>$user->email])->assertOk();
    }

    public function test_missing_optional_otp_secret_still_generates_sends_and_verifies_a_real_registration_code(): void
    {
        config(['smartstop.otp_secret'=>'']);
        $otp=null;
        Mail::shouldReceive('raw')->once()->withArgs(function($body,$callback)use(&$otp){preg_match('/\b(\d{6})\b/',$body,$m);$otp=$m[1];return true;});
        $this->postJson('/api/auth/register',['name'=>'Pendaftar tanpa secret','email'=>'missing-secret@example.test','password'=>'Password123!','category'=>'umum'])
            ->assertCreated()->assertJsonPath('data.otp_sent',true);
        $this->postJson('/api/auth/verify-email',['email'=>'missing-secret@example.test','otp'=>$otp])->assertOk();
        $this->post('/akun/login',['email'=>'missing-secret@example.test','password'=>'Password123!','category'=>'umum'])->assertRedirect('/');
        $service=app(\App\Services\OtpService::class);
        $first=$service->hashOTP(1,'register','123456');
        $this->assertSame($first,$service->hashOTP(1,'register','123456'));
        $this->assertNotSame($first,$service->hashOTP(1,'reset_password','123456'));
        config(['app.key'=>'another-application-key']);
        $this->assertNotSame($first,$service->hashOTP(1,'register','123456'));
        config(['app.key'=>'']);
        $this->expectException(\RuntimeException::class);
        $service->hashOTP(1,'register','123456');
    }
}
