<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\TransitViewData;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class TicketPreviewController extends Controller
{
    public function review(Request $request, TransitViewData $views)
    {
        abort_unless(config('smartstop.ticket_demo', true), 503, 'Pemesanan online belum diaktifkan operator.');
        $data = $request->validate(['from' => 'required|string|max:100', 'to' => 'required|string|max:100', 'date' => 'required|date_format:Y-m-d', 'time' => 'required|date_format:H:i', 'owner' => 'required|string|max:100', 'companions' => 'nullable|array|max:4', 'companions.*.name' => 'required|string|max:100', 'companions.*.card' => 'nullable|file|mimes:jpg,jpeg,png,pdf|max:5120']);
        $context = $views->data($request);
        $route = null;
        foreach ($context['transit']['directions'] as $candidate) {
            $first = array_search($data['from'], $candidate['stops'], true);
            $last = array_search($data['to'], $candidate['stops'], true);
            if ($first !== false && $last !== false && $last > $first) {
                $route = $candidate;
                break;
            }
        }
        if (! $route) {
            throw ValidationException::withMessages(['route' => 'Pilih dua halte berbeda pada lintasan dan arah yang sama.']);
        }
        if (! CarbonImmutable::createFromFormat('!Y-m-d H:i', $data['date'].' '.$data['time'], 'Asia/Jakarta')->isFuture()) {
            throw ValidationException::withMessages(['time' => 'Waktu keberangkatan sudah lewat. Pilih jadwal berikutnya.']);
        }
        if (! in_array($data['time'], $context['transit']['departures'], true)) {
            throw ValidationException::withMessages(['time' => 'Pilih jadwal contoh yang tersedia.']);
        }
        $category = $context['category'];
        $fare = $context['transit']['fares'][$category] ?? null;
        if ($fare === null) {
            throw ValidationException::withMessages(['fare' => 'Tarif belum tersedia. Silakan tunggu informasi operator.']);
        }
        $passengers = [['name' => $data['owner'], 'owner' => true]];
        foreach ($data['companions'] ?? [] as $index => $companion) {
            if ($category !== 'umum' && ! $request->hasFile("companions.$index.card")) {
                throw ValidationException::withMessages(["companions.$index.card" => 'Kartu pelajar teman wajib dipilih untuk pratinjau tarif pelajar.']);
            }
            $passengers[] = ['name' => $companion['name'], 'owner' => false, 'card' => $request->file("companions.$index.card")?->getClientOriginalName(), 'verification' => 'pending'];
        }
        $order = [...$request->only('from', 'to', 'date', 'time'), 'passengers' => $passengers, 'quantity' => count($passengers), 'category' => $category, 'fare' => $fare, 'route' => $route['title'], 'status' => 'reserved', 'demo' => true];
        $request->session()->put('ticket.order', $order);
        $request->session()->put('ticket.draft', [...$request->only('from', 'to', 'date', 'time', 'owner'), 'companions' => array_map(fn ($passenger) => ['name' => $passenger['name']], array_slice($passengers, 1))]);

        return redirect('/pembayaran');
    }

    public function complete(Request $request)
    {
        abort_unless(config('smartstop.ticket_demo', true), 503);
        $order = $request->session()->get('ticket.order');
        if (! $order) {
            return redirect('/tiket');
        }
        if (! CarbonImmutable::parse($order['date'].' '.$order['time'], 'Asia/Jakarta')->isFuture()) {
            return redirect('/tiket')->withErrors(['time' => 'Jadwal telah lewat. Pilih keberangkatan berikutnya.']);
        }
        $request->session()->put('ticket.receipt', [...$order, 'id' => 'DEMO-'.strtoupper(bin2hex(random_bytes(5)))]);
        $request->session()->forget('ticket.order');

        return redirect('/struk');
    }
}
