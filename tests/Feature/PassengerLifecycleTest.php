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
        $this->get('/tiket')->assertOk()->assertSee('Pesan tiket');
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
    public function test_admin_crud_feedback_and_inbox_through_authorized_endpoints(): void
    {
        $this->postJson('/api/layanan/masukan', ['category' => 'Keluhan', 'subject' => 'Halte gelap', 'message' => 'Lampu halte mati.'])->assertCreated();
        $feedback = $this->getJson('/api/layanan/masukan')->assertOk()->json('data.0.id');
        $admin = $this->account('admin');
        $this->asUser($admin);
        foreach (['dashboard','akun','halte','rute','kendaraan','jadwal','informasi','tarif','masukan','verifikasi'] as $module) {
            $this->getJson('/api/admin/'.$module)->assertOk();
            $this->get('/admin/'.$module)->assertOk();
        }
        $this->putJson('/api/admin/masukan/'.$feedback.'/status', ['status' => 'Diproses'])->assertOk();
        $this->putJson('/api/admin/masukan/'.$feedback.'/tanggapan', ['response' => 'Akan diperiksa'])->assertOk();
        $fareId = DB::table('tarif')->where('category', 'umum')->value('id');
        $this->putJson('/api/admin/tarif/'.$fareId, ['label' => 'Umum', 'nominal' => 4500])->assertOk()->assertJsonPath('data.nominal', 4500);
        $info = ['id' => 'INFO-AUDIT', 'title' => 'Pengumuman uji', 'content' => 'Isi informasi', 'category' => 'Pengumuman', 'status' => 'Draf'];
        $this->postJson('/api/admin/informasi', $info)->assertCreated();
        $this->putJson('/api/admin/informasi/INFO-AUDIT', [...$info, 'status' => 'Dipublikasikan'])->assertOk();
        $this->deleteJson('/api/admin/informasi/INFO-AUDIT')->assertOk();
        $this->assertDatabaseMissing('informasi', ['id' => 'INFO-AUDIT']);
        $driver = $this->postJson('/api/admin/akun', ['name' => 'Supir audit', 'email' => 'driver-audit@example.test', 'password' => 'DriverAudit123!', 'role' => 'sopir'])->assertCreated()->json('data.id');
        $this->putJson('/api/admin/akun/'.$driver, ['name' => 'Supir diperbarui', 'phone' => '081234567890'])->assertOk();
        $stop = ['id' => 'HLT-AUDIT001', 'name' => 'Halte audit', 'type' => 'Halte portabel', 'area' => 'Banyumas'];
        $this->postJson('/api/admin/halte', $stop)->assertCreated();
        $route = ['id' => 'RUTE-AUDIT', 'name' => 'Rute audit', 'area' => 'Banyumas', 'direction' => 'Pergi', 'status' => 'Aktif', 'stopIds' => ['HLT-TEST0001', 'HLT-AUDIT001']];
        $this->postJson('/api/admin/rute', $route)->assertCreated();
        $bus = ['id' => 'BUS-AUDIT', 'name' => 'Bus audit', 'plate_number' => 'R 9999 XX', 'capacity' => 30, 'status' => 'Tersedia'];
        $this->postJson('/api/admin/kendaraan', $bus)->assertCreated();
        $schedule = ['id' => 'JAD-AUDIT', 'route_id' => 'RUTE-AUDIT', 'vehicle_id' => 'BUS-AUDIT', 'driver_id' => $driver, 'departure_time' => '08:00', 'arrival_time' => '09:00', 'days' => ['Senin'], 'status' => 'Aktif'];
        $this->postJson('/api/admin/jadwal', $schedule)->assertCreated();
        $this->putJson('/api/admin/jadwal/JAD-AUDIT', [...$schedule, 'departure_time' => '08:10'])->assertOk();
        $this->deleteJson('/api/admin/rute/RUTE-AUDIT')->assertConflict();
        $this->deleteJson('/api/admin/halte/HLT-AUDIT001')->assertConflict();
        $this->deleteJson('/api/admin/kendaraan/BUS-AUDIT')->assertConflict();
        $this->deleteJson('/api/admin/akun/'.$driver)->assertConflict();
        $this->assertDatabaseHas('rute', ['id' => 'RUTE-AUDIT', 'active' => true]);
        $this->deleteJson('/api/admin/jadwal/JAD-AUDIT')->assertOk();
        $this->assertDatabaseMissing('jadwal', ['id' => 'JAD-AUDIT']);
        $this->deleteJson('/api/admin/rute/RUTE-AUDIT')->assertOk();
        $this->assertDatabaseMissing('rute', ['id' => 'RUTE-AUDIT']);
        $this->deleteJson('/api/admin/halte/HLT-AUDIT001')->assertOk();
        $this->assertDatabaseMissing('halte', ['id' => 'HLT-AUDIT001']);
        $this->deleteJson('/api/admin/kendaraan/BUS-AUDIT')->assertOk();
        $this->assertDatabaseMissing('kendaraan', ['id' => 'BUS-AUDIT']);
        $this->deleteJson('/api/admin/akun/'.$driver)->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $driver]);
        $this->assertDatabaseMissing('jadwal_hari', ['schedule_id' => 'JAD-AUDIT']);
        $this->assertDatabaseMissing('rute_halte', ['route_id' => 'RUTE-AUDIT']);
        $this->deleteJson('/api/admin/akun/'.$driver)->assertNotFound();
        $this->asUser($this->buyer);
        $this->getJson('/api/layanan/masukan')->assertJsonPath('data.0.response', 'Akan diperiksa');
        $message = DB::table('notifikasi')->insertGetId(['user_id' => $this->buyer->id, 'type' => 'test', 'title' => 'Pesan uji', 'message' => 'Isi pesan']);
        $this->getJson('/api/penumpang/inbox/unread-count')->assertOk();
        $this->putJson('/api/penumpang/inbox/'.$message.'/dibaca')->assertOk();
        $this->putJson('/api/penumpang/inbox/dibaca-semua')->assertOk();
        $this->assertDatabaseHas('notifikasi', ['id' => $message, 'is_read' => true]);
    }

    public function test_midtrans_checkout_webhook_verification_and_paid_boarding_are_idempotent(): void
    {
        config(['midtrans.server_key' => 'sandbox-test', 'midtrans.signature_secret_key' => 'test-signature', 'midtrans.is_production' => false]);
        \Illuminate\Support\Facades\Http::preventStrayRequests();
        \Illuminate\Support\Facades\Http::fake(['*/snap/v1/transactions' => \Illuminate\Support\Facades\Http::response(['token' => 'test-token', 'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/test-token'])]);
        $order = $this->postJson('/api/penumpang/pesanan', [...$this->payload(1, 'HLT-TEST0002'), 'payment_method' => 'midtrans'])->assertOk()->json('data');
        $path = '/api/penumpang/pesanan/'.$order['id'];
        $this->postJson($path.'/bayar')->assertOk()->assertJsonPath('data.status', 'pending');
        $this->postJson($path.'/bayar')->assertOk();
        \Illuminate\Support\Facades\Http::assertSentCount(1);
        $stored = DB::table('pembayaran')->where('order_id', $order['id'])->first();
        $this->asUser($this->driver);
        $trip = $this->postJson('/api/sopir/perjalanan/mulai', ['schedule_id' => 'JAD-TEST'])->assertCreated()->json('data.id');
        $scan = '/api/sopir/perjalanan/'.$trip.'/tiket';
        $this->postJson($scan, ['code' => $order['tickets'][0]['code'], 'confirm_cash' => true])->assertConflict();
        $this->getJson('/status-armada')->assertJsonPath('fleet.0.passengers', 0);
        $result = ['order_id' => $stored->provider_order_id, 'gross_amount' => '4000.00', 'transaction_status' => 'settlement', 'transaction_id' => 'test-transaction', 'payment_type' => 'bank_transfer'];
        \Illuminate\Support\Facades\Http::fake(['*/status' => \Illuminate\Support\Facades\Http::response($result)]);
        $notice = ['order_id' => $stored->provider_order_id, 'status_code' => '200', 'gross_amount' => '4000.00'];
        $this->postJson('/api/midtrans/notification', [...$notice, 'signature_key' => str_repeat('0', 128)])->assertForbidden();
        $signature = hash('sha512', $notice['order_id'].'2004000.00test-signature');
        for ($i = 0; $i < 2; $i++) {
            $this->postJson('/api/midtrans/notification', [...$notice, 'signature_key' => $signature])->assertOk();
        }
        $this->assertDatabaseHas('tiket', ['code' => $order['tickets'][0]['code'], 'payment_status' => 'paid', 'status' => 'reserved']);
        $this->getJson('/status-armada')->assertJsonPath('fleet.0.passengers', 0);
        for ($i = 0; $i < 2; $i++) {
            $this->postJson($scan, ['code' => $order['tickets'][0]['code'], 'confirm_boarding' => true])->assertOk();
        }
        $this->getJson('/status-armada')->assertJsonPath('fleet.0.passengers', 1);
        \Illuminate\Support\Facades\Http::fake(['*/status' => \Illuminate\Support\Facades\Http::response([...$result, 'transaction_status' => 'pending'])]);
        $this->asUser($this->buyer);
        $this->postJson($path.'/pembayaran/periksa')->assertOk()->assertJsonPath('data.status', 'paid');
        $this->asUser($this->account('penumpang'));
        $this->postJson($path.'/bayar')->assertNotFound();
        $this->postJson($path.'/pembayaran/periksa')->assertNotFound();
    }

    public function test_midtrans_terminal_states_amount_mismatch_and_late_settlement(): void
    {
        config(['midtrans.server_key' => 'sandbox-test', 'midtrans.is_production' => false]);
        foreach (['pending' => 'pending', 'deny' => 'failed', 'cancel' => 'cancelled', 'expire' => 'expired', 'capture' => 'review'] as $provider => $local) {
            $order = $this->postJson('/api/penumpang/pesanan', [...$this->payload(1, 'HLT-TEST0002'), 'payment_method' => 'midtrans'])->assertOk()->json('data');
            $id = DB::table('pembayaran')->insertGetId(['order_id' => $order['id'], 'provider_order_id' => 'TEST-'.Str::uuid(), 'amount' => 4000, 'status' => 'pending']);
            $payment = DB::table('pembayaran')->where('id', $id)->first();
            $result = ['order_id' => $payment->provider_order_id, 'gross_amount' => '4000.00', 'transaction_status' => $provider];
            app(\App\Services\MidtransPayments::class)->apply($id, $result);
            $this->assertDatabaseHas('pembayaran', ['id' => $id, 'status' => $local]);
            if (in_array($local, ['failed','cancelled','expired'])) {
                $this->assertDatabaseHas('tiket', ['code' => $order['tickets'][0]['code'], 'status' => 'expired']);
                app(\App\Services\MidtransPayments::class)->apply($id, [...$result, 'transaction_status' => 'settlement']);
                $this->assertDatabaseHas('pembayaran', ['id' => $id, 'status' => 'paid', 'needs_refund' => true]);
                $this->assertDatabaseHas('tiket', ['code' => $order['tickets'][0]['code'], 'status' => 'expired']);
            }
        }
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        app(\App\Services\MidtransPayments::class)->apply($id, [...$result, 'gross_amount' => '1.00']);
    }

    public function test_midtrans_network_failure_does_not_create_duplicate_checkout(): void
    {
        config(['midtrans.server_key' => 'sandbox-test']);
        \Illuminate\Support\Facades\Http::fake(fn () => throw new \Illuminate\Http\Client\ConnectionException('test disconnect'));
        $order = $this->postJson('/api/penumpang/pesanan', [...$this->payload(1, 'HLT-TEST0002'), 'payment_method' => 'midtrans'])->assertOk()->json('data');
        $path = '/api/penumpang/pesanan/'.$order['id'].'/bayar';
        $this->postJson($path)->assertStatus(503);
        $this->postJson($path)->assertOk()->assertJsonPath('data.status', 'unknown');
        $this->assertDatabaseCount('pembayaran', 1);
        $this->assertDatabaseHas('tiket', ['code' => $order['tickets'][0]['code'], 'payment_status' => 'pending', 'status' => 'reserved']);
    }

    public function test_account_hard_delete_removes_private_children_and_revokes_sessions(): void
    {
        DB::table('masukan')->insert(['user_id' => $this->buyer->id, 'category' => 'Saran', 'subject' => 'Uji hapus', 'message' => 'Isi laporan']);
        DB::table('notifikasi')->insert(['user_id' => $this->buyer->id, 'type' => 'test', 'title' => 'Uji', 'message' => 'Isi']);
        DB::table('email_otps')->insert(['user_id' => $this->buyer->id, 'purpose' => 'register', 'otp_hash' => str_repeat('0', 64), 'expires_at' => now()->addMinutes(5)]);
        $this->postJson('/api/penumpang/kode-pendamping')->assertOk();
        $this->postJson('/api/penumpang/verifikasi', ['category' => 'pelajar', 'institution' => 'Sekolah', 'student_number' => '123',
            'document' => UploadedFile::fake()->createWithContent('kartu.pdf', "%PDF-1.4\nDokumen uji\n%%EOF")])->assertCreated();
        $this->deleteJson('/api/admin/akun/'.$this->buyer->id)->assertForbidden();
        $admin = $this->account('admin');
        $this->asUser($admin);
        $this->deleteJson('/api/admin/akun/'.$admin->id)->assertNotFound();
        $this->deleteJson('/api/admin/akun/'.$this->buyer->id)->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $this->buyer->id]);
        foreach (['auth_sessions','email_otps','kode_pendamping','masukan','notifikasi','verifikasi_pendidikan'] as $table) {
            $this->assertDatabaseMissing($table, ['user_id' => $this->buyer->id]);
        }
    }

    public function test_used_schedule_and_account_cannot_be_deleted_even_for_historical_tickets(): void
    {
        $order = $this->postJson('/api/penumpang/pesanan', $this->payload(1, 'HLT-TEST0002'))->assertOk()->json('data');
        $this->asUser($this->account('admin'));
        $this->deleteJson('/api/admin/jadwal/JAD-TEST')->assertConflict();
        $this->deleteJson('/api/admin/akun/'.$this->buyer->id)->assertConflict();
        $this->assertDatabaseHas('pesanan', ['id' => $order['id']]);
        $this->assertDatabaseHas('users', ['id' => $this->buyer->id]);
        $this->assertDatabaseHas('jadwal', ['id' => 'JAD-TEST']);
    }

    public function test_unexpected_foreign_key_prevents_partial_deletion(): void
    {
        $feedback = DB::table('masukan')->insertGetId(['user_id' => $this->buyer->id, 'category' => 'Saran', 'subject' => 'Uji rollback', 'message' => 'Isi laporan']);
        DB::table('informasi')->insert(['id' => 'INFO-REFERENCE', 'title' => 'Referensi uji', 'category' => 'Pengumuman', 'content' => 'Isi', 'created_by' => $this->buyer->id]);
        $this->asUser($this->account('admin'));
        $this->deleteJson('/api/admin/akun/'.$this->buyer->id)->assertConflict();
        $this->assertDatabaseHas('users', ['id' => $this->buyer->id]);
        $this->assertDatabaseHas('masukan', ['id' => $feedback]);
        $this->assertNotEmpty(DB::table('auth_sessions')->where('user_id', $this->buyer->id)->get());
    }

}
