<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\MidtransPayments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentController extends Controller
{
    public function checkout(Request $request, int $id, MidtransPayments $payments)
    {
        $payment = $payments->checkout($id, $request->attributes->get('smartstop_user')->id);
        return response()->json(['data' => MidtransPayments::publicData($payment)])->header('Cache-Control', 'private, no-store');
    }

    public function refresh(Request $request, int $id, MidtransPayments $payments)
    {
        $payment = DB::table('pembayaran as p')->join('pesanan as o', 'o.id', '=', 'p.order_id')
            ->where('o.id', $id)->where('o.user_id', $request->attributes->get('smartstop_user')->id)->first(['p.*']);
        abort_unless($payment, 404, 'Pembayaran tidak ditemukan.');
        return response()->json(['data' => MidtransPayments::publicData($payments->sync($payment))])->header('Cache-Control', 'private, no-store');
    }

    public function notification(Request $request, MidtransPayments $payments)
    {
        $data = $request->validate(['order_id' => 'required|string|max:50', 'status_code' => 'required|string|max:3',
            'gross_amount' => 'required|string|max:30', 'signature_key' => 'required|string|size:128']);
        $secret = config('midtrans.signature_secret_key');
        abort_unless($secret, 503);
        $expected = hash('sha512', $data['order_id'].$data['status_code'].$data['gross_amount'].$secret);
        abort_unless(hash_equals($expected, $data['signature_key']), 403, 'Tanda tangan notifikasi tidak valid.');
        $payment = DB::table('pembayaran')->where('provider_order_id', $data['order_id'])->first();
        abort_unless($payment, 404);
        $payments->sync($payment);
        return response()->json(['message' => 'Notifikasi diterima.']);
    }
}
