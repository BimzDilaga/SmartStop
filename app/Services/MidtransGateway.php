<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class MidtransGateway
{
    private function client()
    {
        abort_unless(config('midtrans.server_key'), 503, 'Konfigurasi Midtrans belum tersedia.');
        return Http::withBasicAuth(config('midtrans.server_key'), '')->acceptJson()->asJson()->connectTimeout(10)->timeout(25);
    }

    public function create(object $payment): array
    {
        $base = config('midtrans.is_production') ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
        $response = $this->client()->post($base.'/snap/v1/transactions', [
            'transaction_details' => ['order_id' => $payment->provider_order_id, 'gross_amount' => $payment->amount],
            'item_details' => [['id' => 'TIKET-'.$payment->order_id, 'price' => $payment->amount, 'quantity' => 1, 'name' => 'Tiket perjalanan SmartStop']],
            'callbacks' => ['finish' => url('/tiket?payment=return')],
            'expiry' => ['unit' => 'minutes', 'duration' => 15],
        ]);
        abort_unless($response->successful() && is_string($response->json('token')) && is_string($response->json('redirect_url')), 502, 'Midtrans belum dapat membuat pembayaran. Periksa status sebelum mencoba lagi.');
        return $response->json();
    }

    public function status(string $orderId): ?array
    {
        $base = config('midtrans.is_production') ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
        $response = $this->client()->get($base.'/v2/'.rawurlencode($orderId).'/status');
        if ($response->status() === 404 || (string) $response->json('status_code') === '404') {
            return null;
        }
        abort_unless($response->successful() && $response->json('transaction_status'), 502, 'Status pembayaran belum dapat diperiksa.');
        return $response->json();
    }
}
