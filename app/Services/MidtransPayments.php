<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MidtransPayments
{
    public function __construct(private readonly MidtransGateway $gateway) {}

    public function checkout(int $orderId, int $userId): object
    {
        $payment = DB::transaction(function () use ($orderId, $userId) {
            $order = DB::table('pesanan')->where('id', $orderId)->where('user_id', $userId)->lockForUpdate()->first();
            abort_unless($order, 404, 'Pesanan tidak ditemukan.');
            abort_if(DB::table('tiket')->where('order_id',$orderId)->whereIn('status',['cancelled','expired'])->exists(),409,'Pesanan memuat tiket batal atau kedaluwarsa dan tidak dapat dibayar ulang.');
            $existing = DB::table('pembayaran')->where('order_id', $orderId)->first();
            if ($existing) {
                return $existing;
            }
            $tickets = DB::table('tiket')->where('order_id', $orderId)->lockForUpdate()->get();
            abort_if($tickets->isEmpty() || $tickets->contains(fn ($t) => $t->status !== 'reserved' || $t->payment_method !== 'midtrans' || $t->payment_status !== 'pending'), 409, 'Pesanan tidak dapat dibayar melalui Midtrans.');
            $schedule = DB::table('jadwal')->where('id', $order->schedule_id)->first();
            abort_if($order->service_date < now('Asia/Jakarta')->toDateString(), 409, 'Tanggal perjalanan telah lewat.');
            abort_unless($schedule && $schedule->active, 409, 'Jadwal tidak tersedia.');
            abort_if((int) $order->total < 1, 409, 'Nominal pembayaran harus lebih dari nol.');
            $id = DB::table('pembayaran')->insertGetId([
                'order_id' => $orderId, 'provider_order_id' => 'SS-'.Str::uuid(), 'amount' => $order->total,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            return DB::table('pembayaran')->where('id', $id)->first();
        }, 3);
        if ($payment->snap_token || $payment->status !== 'created') {
            return $payment;
        }

        // Persist the claim before contacting Midtrans so concurrent requests cannot create two checkouts.
        $claimed = DB::table('pembayaran')->where('id', $payment->id)->where('status', 'created')->update(['status' => 'initializing', 'updated_at' => now()]);
        abort_unless($claimed, 409, 'Pembayaran sedang dibuat. Periksa status sebentar lagi.');
        try {
            $result = $this->gateway->create($payment);
            $expectedHost = config('midtrans.is_production') ? 'app.midtrans.com' : 'app.sandbox.midtrans.com';
            abort_unless(parse_url($result['redirect_url'], PHP_URL_SCHEME) === 'https' && parse_url($result['redirect_url'], PHP_URL_HOST) === $expectedHost, 502);
            DB::table('pembayaran')->where('id', $payment->id)->update([
                'snap_token' => $result['token'], 'redirect_url' => $result['redirect_url'], 'updated_at' => now(),
            ]);
            DB::table('pembayaran')->where('id', $payment->id)->where('status', 'initializing')->update(['status' => 'pending']);
        } catch (\Throwable $error) {
            report($error);
            DB::table('pembayaran')->where('id', $payment->id)->where('status', 'initializing')->update(['status' => 'unknown', 'updated_at' => now()]);
            abort(503, 'Pembuatan pembayaran belum terkonfirmasi. Periksa status pembayaran sebelum melanjutkan.');
        }
        return DB::table('pembayaran')->where('id', $payment->id)->first();
    }

    public function sync(object $payment): object
    {
        $result = $this->gateway->status($payment->provider_order_id);
        if ($result !== null) {
            $this->apply($payment->id, $result);
        }
        return DB::table('pembayaran')->where('id', $payment->id)->first();
    }

    public function apply(int $paymentId, array $result): void
    {
        DB::transaction(function () use ($paymentId, $result) {
            $reference = DB::table('pembayaran')->where('id', $paymentId)->first();
            abort_unless($reference, 404);
            $order = DB::table('pesanan')->where('id', $reference->order_id)->first();
            // Share the trip lock used by boarding and arrival, including late settlements.
            if ($order->trip_id) {
                DB::table('perjalanan')->where('id', $order->trip_id)->lockForUpdate()->first();
            }
            $order = DB::table('pesanan')->where('id', $order->id)->lockForUpdate()->first();
            $payment = DB::table('pembayaran')->where('id', $paymentId)->lockForUpdate()->first();
            $amount = (string) ($result['gross_amount'] ?? '');
            abort_unless(($result['order_id'] ?? '') === $payment->provider_order_id
                && preg_match('/^[0-9]+(?:\.0{1,2})?$/', $amount) && (int) $amount === (int) $payment->amount, 422, 'Identitas atau nominal pembayaran berbeda.');
            $providerStatus = $result['transaction_status'] ?? '';
            if ($providerStatus === 'partial_refund') {
                if ($payment->status === 'refunded') return;
                // A refund for one cancelled passenger must not invalidate every
                // other ticket on the same order. Reconciliation stays explicit.
                DB::table('pembayaran')->where('id',$paymentId)->update(['needs_refund'=>true,'checked_at'=>now(),'updated_at'=>now()]);
                return;
            }
            $status = match ($providerStatus) {
                'settlement' => 'paid',
                'capture' => ($result['fraud_status'] ?? '') === 'accept' ? 'paid' : 'review',
                'pending', 'authorize' => 'pending',
                'deny', 'failure' => 'failed',
                'cancel' => 'cancelled',
                'expire' => 'expired',
                'refund', 'partial_refund' => 'refunded',
                default => null,
            };
            abort_unless($status, 422, 'Status Midtrans belum didukung.');
            if (in_array($payment->status, ['failed', 'cancelled', 'expired'], true) && in_array($status, ['pending', 'review'], true)) {
                return;
            }
            if (in_array($payment->status, ['paid', 'refunded'], true) && !in_array($status, ['paid', 'refunded'], true)) {
                return;
            }
            if ($payment->status === 'refunded' && $status === 'paid') {
                return;
            }
            $tickets = DB::table('tiket')->where('order_id', $order->id)->lockForUpdate()->get();
            $late = $status === 'paid' && $tickets->contains(fn ($t) => in_array($t->status, ['expired', 'cancelled'], true));
            DB::table('pembayaran')->where('id', $paymentId)->update([
                'status' => $status, 'transaction_id' => $result['transaction_id'] ?? $payment->transaction_id,
                'payment_type' => $result['payment_type'] ?? $payment->payment_type,
                'needs_refund' => $status === 'refunded' ? false : ($payment->needs_refund || $late), 'checked_at' => now(), 'updated_at' => now(),
            ]);
            if ($status === 'paid') {
                DB::table('tiket')->where('order_id', $order->id)->update(['payment_status' => 'paid']);
            } elseif (in_array($status, ['failed', 'cancelled', 'expired', 'refunded'], true)) {
                DB::table('tiket')->where('order_id', $order->id)->where('status', 'reserved')->update(['status' => 'expired']);
                DB::table('tiket')->where('order_id', $order->id)->update(['payment_status' => $status]);
            }
        }, 5);
    }

    public static function publicData(object $payment): array
    {
        return ['order_id' => $payment->order_id, 'status' => $payment->status, 'amount' => $payment->amount,
            'redirect_url' => $payment->redirect_url, 'needs_refund' => (bool) $payment->needs_refund, 'checked_at' => $payment->checked_at];
    }
}
