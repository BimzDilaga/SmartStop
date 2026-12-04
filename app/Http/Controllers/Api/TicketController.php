<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\TicketService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TicketController extends Controller
{
    public function companionCode(Request $request)
    {
        $token = Str::random(32);
        $expires = now()->addMinutes(15);
        DB::table('kode_pendamping')->upsert([[
            'user_id' => $request->attributes->get('smartstop_user')->id, 'token_hash' => hash('sha256', $token), 'expires_at' => $expires,
        ]], ['user_id'], ['token_hash', 'expires_at']);
        return response()->json(['data' => ['code' => $token, 'expires_at' => $expires]])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, TicketService $service)
    {
        $data = $request->validate([
            'payment_method' => 'sometimes|in:cash,midtrans',
            'request_key' => 'required|uuid', 'schedule_id' => 'required|string|max:24', 'service_date' => 'required|date_format:Y-m-d',
            'origin_id' => 'required|string|max:24', 'destination_id' => 'required|string|max:24',
            'companions' => 'sometimes|array|list|max:4', 'companions.*' => 'array:name,code',
            'companions.*.name' => 'required|string|max:100', 'companions.*.code' => 'nullable|string|size:32',
        ]);
        $userId = $request->attributes->get('smartstop_user')->id;
        $id = $service->reserve($userId, $data);
        return $this->orders($userId, $id);
    }

    private function orders(int $userId, ?int $id = null)
    {
        $orders = DB::table('pesanan as o')->join('halte as a', 'a.id', '=', 'o.origin_id')->join('halte as b', 'b.id', '=', 'o.destination_id')
            ->where('o.user_id', $userId)->when($id, fn ($q) => $q->where('o.id', $id))->orderByDesc('o.id')->limit(100)
            ->get(['o.id', 'o.schedule_id', 'o.trip_id', 'o.service_date', 'o.origin_id', 'o.destination_id', 'o.total', 'a.name as origin', 'b.name as destination']);
        $tickets = DB::table('tiket')->whereIn('order_id', $orders->pluck('id'))->get()->groupBy('order_id');
        $payments = DB::table('pembayaran')->whereIn('order_id', $orders->pluck('id'))->get()->keyBy('order_id');
        foreach ($orders as $order) {
            $order->payment = $payments->has($order->id) ? \App\Services\MidtransPayments::publicData($payments[$order->id]) : null;
            $order->tickets = $tickets->get($order->id, collect())->values();
        }
        return response()->json(['data' => $id ? $orders->first() : $orders])->header('Cache-Control', 'private, no-store');
    }

    public function index(Request $request)
    {
        return $this->orders($request->attributes->get('smartstop_user')->id);
    }
}
