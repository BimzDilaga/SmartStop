<?php
namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminDocumentPreviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admin_can_preview_decrypted_card_and_original_download_still_works(): void
    {
        $this->assertSame(':memory:',DB::connection()->getDatabaseName());
        $student=User::create(['name'=>'Pelajar Uji','email'=>'preview-student@example.test','password_hash'=>'TestPassword123!','role'=>'penumpang','category'=>'umum','status'=>'aktif','email_verified_at'=>now()]);
        $admin=User::create(['name'=>'Admin Uji','email'=>'preview-admin@example.test','password_hash'=>'TestPassword123!','role'=>'admin','category'=>'umum','status'=>'aktif']);
        $image=base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII=');
        $id=DB::table('verifikasi_pendidikan')->insertGetId(['user_id'=>$student->id,'category'=>'pelajar','institution'=>'Sekolah Uji','student_number'=>'QA','document_name'=>'kartu.png','document_mime'=>'image/png','document_size'=>strlen($image),'document_data'=>'ENC1:'.Crypt::encryptString($image),'status'=>'Menunggu']);
        $url='/api/admin/verifikasi/'.$id.'/pratinjau';
        $this->getJson($url)->assertUnauthorized();
        foreach([$student,$admin] as $actor) {
            $token=bin2hex(random_bytes(20));DB::table('auth_sessions')->insert(['user_id'=>$actor->id,'token_hash'=>hash('sha256',$token),'expires_at'=>now()->addHour()]);
            $this->withUnencryptedCookie('smartstop_session',$token)->withCredentials();
            if($actor->role!=='admin'){$this->getJson($url)->assertForbidden();continue;}
            $response=$this->get($url)->assertOk()->assertHeader('Content-Type','image/png')->assertHeader('Content-Disposition','inline; filename="verifikasi-'.$id.'.png"');
            $this->assertSame($image,$response->getContent());
            $this->assertStringContainsString('no-store',$response->headers->get('Cache-Control'));
            $this->get('/api/admin/verifikasi/'.$id.'/dokumen')->assertOk()->assertHeader('Content-Disposition','attachment; filename="verifikasi-'.$id.'.png"');
        }
    }
}
