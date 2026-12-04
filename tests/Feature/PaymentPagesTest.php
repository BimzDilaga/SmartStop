<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PaymentPagesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
        config(['smartstop.data_mode'=>'live']);
    }

    public function test_guest_checkout_does_not_display_demo_receipts_in_live_mode(): void
    {
        $this->withSession(['ticket.receipt'=>['id'=>'DEMO-OLD']]);
        foreach (['/pembayaran?order=1','/struk?order=1'] as $path) {
            $this->get($path)->assertOk()->assertSee('Masuk untuk melihat pesanan')->assertDontSee('DEMO-OLD')->assertDontSee('data-checkout-content',false);
        }
    }

    public function test_authenticated_pages_keep_backend_field_names_and_separate_checkout_stages(): void
    {
        $user=User::create(['name'=>'Penumpang Pengujian','email'=>'payment-pages@example.test','password_hash'=>'ExamplePassword42!','role'=>'penumpang','category'=>'umum','status'=>'aktif','email_verified_at'=>now()]);
        DB::table('auth_sessions')->insert(['user_id'=>$user->id,'token_hash'=>hash('sha256','payment-pages-test-token'),'expires_at'=>now()->addHour()]);
        $this->withUnencryptedCookie('smartstop_session','payment-pages-test-token')->withCredentials();
        $this->get('/tiket')->assertOk()->assertSee('data-live-booking',false)->assertSee('name="schedule_id"',false)->assertSee('name="origin_id"',false)->assertSee('name="destination_id"',false)->assertSee('name="payment_method"',false);
        $this->get('/pembayaran?order=1')->assertOk()->assertSee('data-live-checkout="pembayaran"',false);
        $this->get('/struk?order=1')->assertOk()->assertSee('data-live-checkout="struk"',false);
        $this->getJson('/api/penumpang/pesanan')->assertOk()->assertJsonPath('data',[]);
    }
}
