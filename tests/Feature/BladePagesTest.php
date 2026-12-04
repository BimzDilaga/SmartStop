<?php

namespace Tests\Feature;

use App\Http\Controllers\Web\AdminPageController;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class BladePagesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public static function publicPages(): array
    {
        return array_map(fn ($path) => [$path], ['/', '/jadwal', '/peta-halte', '/koridor', '/infrastruktur', '/tiket', '/tiket?kategori=pelajar', '/pembayaran', '/struk', '/lapor', '/masuk', '/daftar', '/pulihkan', '/verifikasi-email', '/reset-sandi', '/admin/masuk', '/supir/masuk']);
    }

    #[DataProvider('publicPages')]
    public function test_public_page_is_rendered_by_laravel_without_react(string $path): void
    {
        $this->get($path)->assertOk()->assertSee('<html lang="id">', false)->assertDontSee('createRoot(')->assertDontSee('@viteReactRefresh')->assertDontSee('id="root"', false);
    }

    public function test_home_is_public_and_login_is_an_explicit_action(): void
    {
        $this->get('/')->assertOk()->assertSee('Perjalanan')->assertSee(url('/masuk'), false)->assertDontSee('name="password"', false);
        $this->get('/masuk')->assertOk()->assertSee('name="category"', false)->assertSee('value="umum"', false)->assertSee('value="pelajar"', false);
        $this->get('/daftar')->assertSee('name="_token"', false)->assertSee('name="phone"', false)->assertSee('value="umum"', false)->assertSee('value="pelajar"', false);
    }

    public function test_private_pages_require_the_correct_login(): void
    {
        $this->get('/admin')->assertRedirect('/admin/masuk');
        $this->get('/supir')->assertRedirect('/supir/masuk');
        $this->get('/profil')->assertRedirect('/masuk');
        $this->get('/verifikasi-pendidikan')->assertRedirect('/masuk');
    }

    public function test_report_page_prefills_station_but_keeps_unsupported_uploads_and_contact_links_inactive(): void
    {
        $this->get('/lapor?halte=Terminal%20Bulupitu&kategori=Antrean%20padat')
            ->assertOk()->assertSee('PUSAT LAPOR &amp; ASPIRASI', false)
            ->assertSee('value="Terminal Bulupitu"', false)
            ->assertSee('Masuk untuk Kirim Laporan')
            ->assertSee('Unggah foto segera tersedia')
            ->assertSee('Segera tersedia')
            ->assertDontSee('href="tel:', false)->assertDontSee('https://wa.me/');
    }

    public function test_demo_admin_requires_an_explicit_local_flag(): void
    {
        $this->get('/demo/admin')->assertNotFound();
        config(['smartstop.demo_admin' => true]);
        foreach (array_keys(AdminPageController::MODULES) as $module) {
            $this->get('/demo/admin/'.$module)->assertOk()->assertSee('Pratinjau lokal');
        }
        $this->app->detectEnvironment(fn () => 'production');
        $this->get('/demo/admin')->assertNotFound();
    }
}
