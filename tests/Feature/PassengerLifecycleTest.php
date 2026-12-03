<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\TransitTestSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class PassengerLifecycleTest extends TestCase
{
    private User $buyer;
    private User $driver;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        if (DB::connection()->getDriverName() === 'sqlite') {
            $this->assertSame(':memory:', DB::connection()->getDatabaseName());
            $this->artisan('migrate');
        } else {
            $this->assertSame('smartstop_backend_test', DB::connection()->getDatabaseName());
        }
        DB::beginTransaction();
        $this->seed(TransitTestSeeder::class);
        $this->driver = User::where('email', 'driver-transit-test@example.test')->firstOrFail();
        $this->buyer = $this->account('penumpang');
        $this->travelTo(today()->setTime(12, 0));
        $this->asUser($this->buyer);
        config(['smartstop.data_mode' => 'live']);
    }

    protected function tearDown(): void
    {
        DB::rollBack();
        parent::tearDown();
    }

    private function account(string $role): User
    {
        return User::create(['name' => 'Akun Uji', 'role' => $role, 'email' => Str::uuid().'@example.test', 'category' => 'umum',
            'status' => 'aktif', 'password_hash' => Str::random(40), 'email_verified_at' => now()]);
    }

    private function asUser(User $user): void
    {
        $token = Str::random(40);
        DB::table('auth_sessions')->insert(['user_id' => $user->id, 'token_hash' => hash('sha256', $token), 'expires_at' => now()->addHour()]);
        $this->withUnencryptedCookie('smartstop_session', $token)->withCredentials();
    }

    private function payload(int $count, string $destination): array
    {
        return ['request_key' => (string) Str::uuid(), 'schedule_id' => 'JAD-TEST', 'service_date' => now()->toDateString(),
            'origin_id' => 'HLT-TEST0001', 'destination_id' => $destination, 'companions' => array_fill(0, $count - 1, ['name' => 'Teman umum'])];
    }

    public function test_reserve_board_collect_cash_and_repeat_jompo_report(): void
    {
        $this->travelTo(today()->setTime(12, 0));
        $codes = [];
        foreach ([4, 5, 5, 5, 5, 2] as $i => $count) {
            $body = $this->payload($count, $i === 0 ? 'HLT-TEST0002' : 'HLT-TEST0003');
            $order = $this->postJson('/api/penumpang/pesanan', $body)->assertOk()->assertJsonPath('data.total', $count * 4000)->json('data');
            $this->postJson('/api/penumpang/pesanan', $body)->assertOk()->assertJsonPath('data.id', $order['id']);
            array_push($codes, ...array_column($order['tickets'], 'code'));
        }
        $this->postJson('/api/penumpang/pesanan', $this->payload(5, 'HLT-TEST0003'))->assertConflict();
        $this->get('/tiket')->assertOk()->assertSee('Pesan tiket tunai');
        $this->asUser($this->driver);
        $tripId = $this->postJson('/api/sopir/perjalanan/mulai', ['schedule_id' => 'JAD-TEST'])->assertCreated()->assertJsonPath('data.passengers', 0)->json('data.id');
        $url = '/api/sopir/perjalanan/'.$tripId;
        foreach ($codes as $code) {
            $this->postJson($url.'/tiket', ['code' => $code, 'confirm_cash' => false])->assertOk()->assertJsonPath('data.payment_status', 'pending');
            $this->postJson($url.'/tiket', ['code' => $code, 'confirm_cash' => true])->assertOk()->assertJsonPath('data.payment_status', 'paid');
        }
        $this->postJson($url.'/tiket', ['code' => end($codes), 'confirm_cash' => true])->assertOk();
        $this->getJson('/status-armada')->assertJsonPath('fleet.0.passengers', 26);
        for ($i = 0; $i < 2; $i++) {
            $this->putJson($url.'/halte', ['stop_id' => 'HLT-TEST0002'])->assertOk()->assertJsonPath('data.passengers', 22);
            $this->getJson('/status-armada')->assertJsonPath('fleet.0.passengers', 22);
        }
        $this->assertSame(4, DB::table('tiket')->where('status', 'completed')->count());
        $this->asUser($this->buyer);
        $this->getJson('/api/penumpang/bus')->assertJsonPath('data.0.passengers', 22);
        $this->postJson($url.'/tiket', ['code' => end($codes), 'confirm_cash' => true])->assertForbidden();
        $this->asUser($this->account('penumpang'));
        $this->getJson('/api/penumpang/pesanan')->assertJsonPath('data', []);
    }

    public function test_admin_can_publish_verified_stop_details(): void
    {
        $this->asUser($this->account('admin'));
        $data = ['name' => 'Halte Uji', 'type' => 'Terminal bus', 'area' => 'Banyumas', 'verified' => true,
            'facilities' => ['Kanopi'], 'photo_url' => 'https://example.test/halte.jpg'];
        $this->putJson('/api/admin/halte/HLT-TEST0001', $data)->assertStatus(400);
        $this->putJson('/api/admin/halte/HLT-TEST0001', [...$data, 'lat' => -7.4, 'lng' => 109.2])->assertOk();
        $this->getJson('/api/halte')->assertJsonFragment(['facilities' => ['Kanopi'], 'photo_url' => $data['photo_url'], 'verified' => true]);
    }

    public function test_private_document_review_and_individual_companion_fare(): void
    {
        $this->travelTo(today()->setTime(12, 0));
        $admin = $this->account('admin');
        $friend = $this->account('penumpang');
        $raw = "%PDF-1.4\nDokumen uji\n%%EOF";
        foreach (['Ditolak', 'Disetujui'] as $decision) {
            $this->asUser($friend);
            $id = $this->postJson('/api/penumpang/verifikasi', ['category' => 'pelajar', 'institution' => 'Sekolah uji', 'student_number' => '123',
                'document' => UploadedFile::fake()->createWithContent('kartu.pdf', $raw)])->assertCreated()->json('data.id');
            $this->assertNotSame($raw, DB::table('verifikasi_pendidikan')->where('id', $id)->value('document_data'));
            $this->getJson('/api/admin/verifikasi/'.$id.'/dokumen')->assertForbidden();
            $this->asUser($admin);
            $this->assertSame($raw, $this->get('/api/admin/verifikasi/'.$id.'/dokumen')->assertOk()->getContent());
            $this->putJson('/api/admin/verifikasi/'.$id.'/review', ['status' => $decision, 'admin_note' => 'Hasil pemeriksaan'])->assertOk();
            $this->assertSame($decision === 'Disetujui' ? 'pelajar' : 'umum', $friend->fresh()->category);
        }
        $this->asUser($friend);
        $code = $this->postJson('/api/penumpang/kode-pendamping')->assertOk()->json('data.code');
        $this->asUser($this->buyer);
        $body = $this->payload(2, 'HLT-TEST0002');
        $body['companions'][0]['code'] = $code;
        $this->postJson('/api/penumpang/pesanan', $body)->assertOk()->assertJsonPath('data.total', 6000);
        $body['request_key'] = (string) Str::uuid();
        $this->postJson('/api/penumpang/pesanan', $body)->assertUnprocessable();
    }
}
