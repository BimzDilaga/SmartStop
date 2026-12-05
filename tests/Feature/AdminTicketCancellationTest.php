<?php
namespace Tests\Feature;

use App\Models\User;
use App\Services\TicketService;
use App\Services\MidtransPayments;
use Database\Seeders\TransitTestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminTicketCancellationTest extends TestCase
{
    use RefreshDatabase;
    private User $buyer;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();$this->assertSame(':memory:',DB::connection()->getDatabaseName());$this->seed(TransitTestSeeder::class);
        $this->buyer=User::create(['name'=>'Pembeli Uji','email'=>'cancel-buyer@example.test','password_hash'=>'TestPass123!','role'=>'penumpang','category'=>'umum','status'=>'aktif','email_verified_at'=>now()]);
        $this->admin=User::create(['name'=>'Admin Uji','email'=>'cancel-admin@example.test','password_hash'=>'TestPass123!','role'=>'admin','category'=>'umum','status'=>'aktif']);
        config(['midtrans.server_key'=>'test-key']);
    }
    private function loginAs(User $user): void
    {
        $token=Str::random(40);DB::table('auth_sessions')->insert(['user_id'=>$user->id,'token_hash'=>hash('sha256',$token),'expires_at'=>now()->addHour()]);
        $this->withUnencryptedCookie('smartstop_session',$token)->withCredentials();
    }
    private function order(string $method='cash'): object
    {
        $id=app(TicketService::class)->reserve($this->buyer->id,['request_key'=>(string)Str::uuid(),'schedule_id'=>'JAD-TEST','service_date'=>now('Asia/Jakarta')->addDay()->toDateString(),'origin_id'=>'HLT-TEST0001','destination_id'=>'HLT-TEST0003','payment_method'=>$method,'companions'=>[['name'=>'Teman Uji']]]);
        return (object)['id'=>$id,'tickets'=>DB::table('tiket')->where('order_id',$id)->get()];
    }
    private function url(object $order, ?string $code=null): string
    {
        return '/api/admin/riwayat-pembelian/'.$order->id.'/tiket/'.($code??$order->tickets[0]->code).'/batalkan';
    }
    public function test_cancel_unpaid_cash_keeps_history_and_other_passengers_and_is_idempotent(): void
    {
        $order=$this->order();$url=$this->url($order);
        $this->postJson($url,['reason'=>'Permintaan penumpang'])->assertUnauthorized();
        $this->loginAs($this->buyer);$this->postJson($url,['reason'=>'Permintaan penumpang'])->assertForbidden();
        $this->loginAs($this->admin);$this->postJson($url,['reason'=>' '])->assertUnprocessable();
        $this->postJson($url,['reason'=>'Permintaan penumpang'])->assertOk()->assertJsonPath('data.refund_required',false);
        $this->postJson($url,['reason'=>'Permintaan penumpang'])->assertOk()->assertJsonPath('data.changed',false);
        $this->putJson(str_replace('/batalkan','/status',$url),['status'=>'process'])->assertConflict();
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[0]->code,'status'=>'cancelled','payment_status'=>'void','admin_status'=>'done']);
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[1]->code,'status'=>'reserved','payment_status'=>'pending']);
        $this->assertDatabaseHas('pesanan',['id'=>$order->id,'total'=>8000]);$this->assertDatabaseCount('tiket',2);
        $this->postJson($this->url($order,(string)Str::uuid()),['reason'=>'Permintaan penumpang'])->assertNotFound();
    }
    public function test_paid_online_cancel_requires_refund_preserves_other_paid_tickets_and_handles_provider_refunds(): void
    {
        $order=$this->order('midtrans');DB::table('tiket')->where('order_id',$order->id)->update(['payment_status'=>'paid']);
        $paymentId=DB::table('pembayaran')->insertGetId(['order_id'=>$order->id,'provider_order_id'=>'SS-CANCEL-TEST','amount'=>8000,'status'=>'paid']);
        $this->loginAs($this->admin);$this->postJson($this->url($order),['reason'=>'Penumpang batal berangkat'])->assertOk()->assertJsonPath('data.refund_required',true);
        $this->assertDatabaseHas('pembayaran',['id'=>$paymentId,'status'=>'paid','needs_refund'=>true]);
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[0]->code,'status'=>'cancelled','payment_status'=>'paid']);
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[1]->code,'status'=>'reserved','payment_status'=>'paid']);
        $this->loginAs($this->buyer);$this->postJson('/api/penumpang/pesanan/'.$order->id.'/bayar')->assertConflict();
        $service=app(MidtransPayments::class);$event=['order_id'=>'SS-CANCEL-TEST','gross_amount'=>'8000.00','transaction_status'=>'partial_refund'];
        $service->apply($paymentId,$event);
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[1]->code,'status'=>'reserved','payment_status'=>'paid']);
        $service->apply($paymentId,[...$event,'transaction_status'=>'refund']);
        $this->assertDatabaseHas('pembayaran',['id'=>$paymentId,'status'=>'refunded','needs_refund'=>false]);
        $service->apply($paymentId,$event);
        $this->assertDatabaseHas('pembayaran',['id'=>$paymentId,'status'=>'refunded','needs_refund'=>false]);
    }
    public function test_paid_cash_can_cancel_but_boarded_or_completed_tickets_cannot(): void
    {
        $order=$this->order();$this->loginAs($this->admin);
        DB::table('tiket')->where('code',$order->tickets[0]->code)->update(['payment_status'=>'paid']);
        $this->postJson($this->url($order),['reason'=>'Penumpang batal berangkat'])->assertOk()->assertJsonPath('data.refund_required',true);
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[0]->code,'payment_status'=>'paid','status'=>'cancelled']);
        foreach(['boarded','completed'] as $status){
            DB::table('tiket')->where('code',$order->tickets[1]->code)->update(['status'=>$status,'payment_status'=>'paid']);
            $this->postJson($this->url($order,$order->tickets[1]->code),['reason'=>'Permintaan penumpang'])->assertConflict();
        }
    }
    public function test_payment_arriving_after_cancellation_never_reactivates_cancelled_ticket(): void
    {
        $order=$this->order('midtrans');$paymentId=DB::table('pembayaran')->insertGetId(['order_id'=>$order->id,'provider_order_id'=>'SS-LATE-CANCEL','amount'=>8000,'status'=>'pending']);
        $this->loginAs($this->admin);$this->postJson($this->url($order),['reason'=>'Penumpang batal berangkat'])->assertOk();
        app(MidtransPayments::class)->apply($paymentId,['order_id'=>'SS-LATE-CANCEL','gross_amount'=>'8000.00','transaction_status'=>'settlement']);
        $this->assertDatabaseHas('tiket',['code'=>$order->tickets[0]->code,'status'=>'cancelled','payment_status'=>'paid']);
        $this->assertDatabaseHas('pembayaran',['id'=>$paymentId,'needs_refund'=>true]);
    }
}
