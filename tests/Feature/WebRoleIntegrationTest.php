<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class WebRoleIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->assertSame('sqlite', DB::connection()->getDriverName());
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
    }

    private function login(string $role, string $action, string $redirect): string
    {
        User::create(['name' => 'Akun Uji', 'email' => $role.'@example.test', 'password_hash' => 'UjiSmartStop123!', 'role' => $role, 'category' => 'umum', 'status' => 'aktif', 'email_verified_at' => now()]);
        $response = $this->post('/akun/'.$action, ['email' => $role.'@example.test', 'password' => 'UjiSmartStop123!']);
        $response->assertRedirect($redirect)->assertCookie('smartstop_session');
        $cookie = collect($response->headers->getCookies())->first(fn ($cookie) => $cookie->getName() === 'smartstop_session');
        $this->assertDatabaseCount('auth_sessions', 1);
        $this->withUnencryptedCookie('smartstop_session', $cookie->getValue());
        $this->withCredentials();

        return $cookie->getValue();
    }

    public function test_blade_admin_login_reuses_backend_cookie_and_logout_revokes_it(): void
    {
        $this->login('admin', 'admin', '/admin');
        $this->get('/admin/rute')->assertOk()->assertSee('Kelola Rute');
        $this->getJson('/api/admin/dashboard')->assertOk()->assertJsonPath('data.statistics.total_routes', 0);
        $this->post('/akun/logout')->assertRedirect('/masuk');
        $this->assertDatabaseCount('auth_sessions', 0);
        $this->get('/admin')->assertRedirect('/admin/masuk');
    }

    public function test_passenger_cannot_open_admin_or_driver_views(): void
    {
        $this->login('penumpang', 'login', '/');
        $this->get('/profil')->assertOk()->assertSee('Akun Uji');
        $this->get('/verifikasi-pendidikan')->assertOk();
        $this->get('/inbox')->assertOk();
        $this->get('/admin')->assertForbidden();
        $this->get('/supir')->assertForbidden();
    }

    public function test_driver_dashboard_uses_own_role_and_is_not_an_admin(): void
    {
        $this->login('sopir', 'supir', '/supir');
        $this->get('/supir')->assertOk()->assertSee('Penugasan perjalananmu.');
        $this->getJson('/api/sopir/jadwal')->assertOk()->assertJsonPath('data', []);
        $this->get('/admin')->assertForbidden();
        $this->get('/verifikasi-pendidikan')->assertForbidden();
    }

    public function test_authenticated_report_submission_is_saved_and_visible_in_own_history(): void
    {
        $this->login('penumpang', 'login', '/');
        $this->get('/lapor')->assertOk()->assertSee('Kirim Laporan Sekarang')->assertSee('Laporan &amp; tanggapan untukmu', false);
        $this->postJson('/api/layanan/masukan', [
            'category' => 'Keluhan', 'subject' => 'Fasilitas halte · Terminal Bulupitu',
            'message' => "Lokasi: Terminal Bulupitu\nUrgensi: Standar\nPapan informasi rusak.",
        ])->assertCreated()->assertJsonPath('message', 'Laporan terkirim.');
        $this->getJson('/api/layanan/masukan')->assertOk()->assertJsonPath('data.0.subject', 'Fasilitas halte · Terminal Bulupitu');
        $this->assertDatabaseCount('masukan', 1);
    }

    public function test_live_mode_does_not_invent_demo_routes_fares_or_bus_positions(): void
    {
        config(['smartstop.data_mode' => 'live']);
        $this->get('/peta-halte')->assertOk()->assertViewHas('transit', fn ($data) => $data['directions'] === [] && $data['fares'] === [] && $data['fleet'] === [] && ! $data['demo']);
        $this->get('/status-armada')->assertOk()->assertJsonPath('fleet', []);
    }

    public function test_admin_route_changes_and_driver_stop_reports_reach_the_blade_snapshot(): void
    {
        $this->login('admin', 'admin', '/admin');
        foreach (['HLT-TEST000A', 'HLT-TEST000B'] as $id) {
            $this->postJson('/api/admin/halte', ['id' => $id, 'name' => $id, 'type' => 'Terminal bus', 'area' => 'Banyumas', 'verified' => false])->assertCreated();
        }
        $route = ['id' => 'RUTE-UJI', 'name' => 'Rute Baru', 'area' => 'Banyumas', 'direction' => 'Pergi', 'status' => 'Aktif', 'stopIds' => ['HLT-TEST000A', 'HLT-TEST000B']];
        $this->postJson('/api/admin/rute', $route)->assertCreated();
        $this->putJson('/api/admin/rute/RUTE-UJI', [...$route, 'name' => 'Rute Diperbarui'])->assertOk();
        $this->postJson('/api/admin/kendaraan', ['id' => 'BUS-UJI', 'name' => 'Bus Uji', 'plate_number' => 'AA 1234 ZZ', 'capacity' => 40, 'status' => 'Tersedia'])->assertCreated();
        $driver = User::create(['name' => 'Supir Privat Uji', 'email' => 'supir-uji@example.test', 'password_hash' => 'UjiSmartStop123!', 'role' => 'sopir', 'category' => 'umum', 'status' => 'aktif', 'email_verified_at' => now()]);
        $this->postJson('/api/admin/jadwal', ['id' => 'JADWAL-UJI', 'route_id' => 'RUTE-UJI', 'vehicle_id' => 'BUS-UJI', 'driver_id' => $driver->id, 'departure_time' => '06:00', 'arrival_time' => '07:00', 'days' => ['Senin'], 'status' => 'Aktif'])->assertCreated();
        $tripId = DB::table('perjalanan')->insertGetId(['schedule_id' => 'JADWAL-UJI', 'route_id' => 'RUTE-UJI', 'vehicle_id' => 'BUS-UJI', 'driver_id' => $driver->id, 'service_date' => now()->toDateString(), 'last_stop_id' => 'HLT-TEST000A', 'status' => 'Berjalan', 'started_at' => now()]);
        $response = $this->postJson('/api/auth/driver/login', ['email' => $driver->email, 'password' => 'UjiSmartStop123!'])->assertOk();
        $cookie = collect($response->headers->getCookies())->first(fn ($cookie) => $cookie->getName() === 'smartstop_session');
        $this->withUnencryptedCookie('smartstop_session', $cookie->getValue());
        $this->putJson('/api/sopir/perjalanan/'.$tripId.'/halte', ['stop_id' => 'HLT-TEST000B'])->assertOk();
        $reportedAt = DB::table('perjalanan')->where('id', $tripId)->value('reported_at');
        $this->assertNotNull($reportedAt);
        $this->travel(1)->minutes();
        $this->putJson('/api/sopir/perjalanan/'.$tripId.'/halte', ['stop_id' => 'HLT-TEST000B'])->assertOk();
        $this->assertDatabaseHas('perjalanan', ['id' => $tripId, 'reported_at' => $reportedAt]);
        config(['smartstop.data_mode' => 'live']);
        $this->get('/peta-halte')->assertOk()->assertViewHas('transit', fn ($data) => $data['directions'][0]['title'] === 'Rute Diperbarui' && $data['directions'][0]['stopIds'] === ['HLT-TEST000A', 'HLT-TEST000B']);
        $this->get('/status-armada')->assertOk()->assertJsonPath('fleet.0.stopPosition', 1)->assertJsonPath('fleet.0.passengers', 0)->assertJsonPath('fleet.0.reportedAt', fn ($value) => is_string($value) && strtotime($value) !== false)->assertDontSee('Supir Privat Uji');
    }

    public function test_passenger_can_register_and_login_as_pelajar_or_umum_with_email_otp(): void
    {
        config(['smartstop.otp_secret' => 'test-otp-secret-key', 'smartstop.otp_mode' => 'email']);
        $capturedOtp = null;
        \Illuminate\Support\Facades\Mail::shouldReceive('raw')
            ->once()
            ->withArgs(function (string $body, \Closure $callback) use (&$capturedOtp) {
                if (preg_match('/\b(\d{6})\b/', $body, $matches)) {
                    $capturedOtp = $matches[1];
                }

                return $capturedOtp !== null;
            });

        $rawCard = "%PDF-1.4\nKartu pelajar uji\n%%EOF";
        $this->post('/akun/register', [
            'name' => 'Pelajar Uji',
            'phone' => '081234567890',
            'email' => 'pelajar.uji@gmail.com',
            'password' => 'Rahasia123!',
            'category' => 'pelajar',
            'document' => \Illuminate\Http\UploadedFile::fake()->createWithContent('kartu-pelajar.pdf', $rawCard),
        ])->assertRedirect('/verifikasi-email');

        $this->assertNotNull($capturedOtp);
        $this->assertDatabaseHas('users', ['email' => 'pelajar.uji@gmail.com', 'category' => 'pelajar', 'status' => 'menunggu_verifikasi']);
        $this->assertDatabaseHas('verifikasi_pendidikan', ['document_name' => 'kartu-pelajar.pdf', 'category' => 'pelajar', 'status' => 'Menunggu']);

        $this->post('/akun/verify', [
            'email' => 'pelajar.uji@gmail.com',
            'otp' => $capturedOtp,
        ])->assertRedirect('/masuk');

        $this->assertDatabaseHas('users', ['email' => 'pelajar.uji@gmail.com', 'status' => 'aktif']);

        $this->post('/akun/login', [
            'email' => 'pelajar.uji@gmail.com',
            'password' => 'Rahasia123!',
            'category' => 'umum',
        ])->assertSessionHasErrors('form');

        $this->post('/akun/login', [
            'email' => 'pelajar.uji@gmail.com',
            'password' => 'Rahasia123!',
            'category' => 'pelajar',
        ])->assertRedirect('/')->assertCookie('smartstop_session');

        User::create([
            'name' => 'Umum Uji',
            'email' => 'umum.uji@gmail.com',
            'password_hash' => 'Rahasia123!',
            'role' => 'penumpang',
            'category' => 'umum',
            'status' => 'aktif',
            'email_verified_at' => now(),
        ]);

        $this->post('/akun/login', [
            'email' => 'umum.uji@gmail.com',
            'password' => 'Rahasia123!',
            'category' => 'pelajar',
        ])->assertSessionHasErrors('form');
    }
}
