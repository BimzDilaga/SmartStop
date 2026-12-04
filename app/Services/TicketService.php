<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TicketService
{
    public static function onboard()
    {
        return DB::table('tiket as t')->join('pesanan as o', 'o.id', '=', 't.order_id')
            ->selectRaw('count(*)')->whereColumn('o.trip_id', 'p.id')->where('t.status', 'boarded');
    }

    public static function hasOpenTickets(string $field, string $id): bool
    {
        return DB::table('pesanan as o')->join('jadwal as j', 'j.id', '=', 'o.schedule_id')
            ->join('tiket as t', 't.order_id', '=', 'o.id')->leftJoin('perjalanan as p', 'p.id', '=', 'o.trip_id')
            ->where($field, $id)->whereIn('t.status', ['reserved', 'boarded'])
            ->where(fn ($q) => $q->where('o.service_date', '>=', now('Asia/Jakarta')->toDateString())->orWhere('p.status', 'Berjalan'))
            ->lockForUpdate()->exists();
    }

    public function reserve(int $userId, array $data): int
    {
        abort_if(($data['payment_method'] ?? 'cash') === 'midtrans' && ! config('midtrans.server_key'), 503, 'Pembayaran online belum diaktifkan.');
        $fingerprint = hash('sha256', json_encode([$data['schedule_id'], $data['service_date'], $data['origin_id'], $data['destination_id'], $data['companions'] ?? [], $data['payment_method'] ?? 'cash'], JSON_THROW_ON_ERROR));
        return DB::transaction(function () use ($userId, $data, $fingerprint) {
            $owner = DB::table('users')->where('id', $userId)->lockForUpdate()->first();
            abort_unless($owner && $owner->role === 'penumpang' && $owner->status === 'aktif', 403);
            $previous = DB::table('pesanan')->where('user_id', $userId)->where('request_key', $data['request_key'])->lockForUpdate()->first();
            if ($previous) {
                abort_unless(hash_equals($previous->request_hash, $fingerprint), 409, 'Permintaan ulang memiliki isi berbeda.');
                return $previous->id;
            }

            // Every buyer locks the same schedule before reading the seats for this departure.
            $schedule = DB::table('jadwal')->where('id', $data['schedule_id'])->where('active', true)->where('status', 'Aktif')->lockForUpdate()->first();
            abort_unless($schedule, 404, 'Jadwal tidak ditemukan.');
            $date = CarbonImmutable::parse($data['service_date'], 'Asia/Jakarta');
            $day = $date->locale('id')->dayName;
            abort_unless(DB::table('jadwal_hari')->where('schedule_id', $schedule->id)->where('day', $day)->exists(), 422, 'Jadwal tidak beroperasi pada hari pilihan.');
            $trip = DB::table('perjalanan')->where('schedule_id', $schedule->id)->where('service_date', $data['service_date'])->lockForUpdate()->first();
            $departure = $date->setTimeFromTimeString($schedule->departure_time);
            abort_if($trip ? $trip->status !== 'Berjalan' || !$date->isToday() : !$departure->isFuture(), 409, 'Keberangkatan sudah lewat.');
            $vehicle = DB::table('kendaraan')->where('id', $schedule->vehicle_id)->where('active', true)->where('status', '<>', 'Perawatan')->lockForUpdate()->first();
            abort_unless($vehicle && DB::table('rute')->where('id', $schedule->route_id)->where('active', true)->where('status', 'Aktif')->lockForUpdate()->exists(), 409, 'Armada atau rute belum tersedia.');
            $stops = DB::table('rute_halte as rh')->join('halte as h', 'h.id', '=', 'rh.stop_id')->where('h.active', true)->where('rh.route_id', $schedule->route_id)->pluck('rh.urutan', 'rh.stop_id');
            $from = $stops->get($data['origin_id']);
            $to = $stops->get($data['destination_id']);
            abort_if($from === null || $to === null || $to <= $from || ($trip && $from < $stops->get($trip->last_stop_id, PHP_INT_MAX)), 422, 'Periksa halte asal, tujuan, dan posisi bus.');

            $occupied = DB::table('pesanan as o')->join('tiket as t', 't.order_id', '=', 'o.id')
                ->where('o.schedule_id', $schedule->id)->where('o.service_date', $data['service_date'])
                ->whereIn('t.status', ['reserved', 'boarded'])->get(['o.origin_id', 'o.destination_id']);
            $quantity = 1 + count($data['companions'] ?? []);
            foreach ($stops as $position) {
                if ($position >= $from && $position < $to) {
                    $taken = $occupied->filter(fn ($ticket) => $stops->get($ticket->origin_id, 0) <= $position && $position < $stops->get($ticket->destination_id, PHP_INT_MAX))->count();
                    abort_if($taken + $quantity > $vehicle->capacity, 409, 'Kursi pada segmen perjalanan ini tidak mencukupi.');
                }
            }

            $people = [[$owner->name, $owner->id]];
            foreach ($data['companions'] ?? [] as $friend) {
                if (empty($friend['code'])) {
                    $people[] = [$friend['name'], null];
                    continue;
                }
                $proof = DB::table('kode_pendamping')->where('token_hash', hash('sha256', $friend['code']))->where('expires_at', '>', now())->lockForUpdate()->first();
                abort_unless($proof && $proof->user_id != $userId, 422, 'Kode teman tidak berlaku.');
                $person = DB::table('users')->where('id', $proof->user_id)->where('role', 'penumpang')->where('status', 'aktif')->lockForUpdate()->first();
                abort_unless($person, 422, 'Akun teman tidak aktif.');
                $people[] = [$person->name, $person->id];
                DB::table('kode_pendamping')->where('user_id', $proof->user_id)->delete();
            }
            $fares = DB::table('tarif')->pluck('nominal', 'category');
            $tickets = [];
            foreach ($people as [$name, $id]) {
                $category = $id ? DB::table('verifikasi_pendidikan')->where('user_id', $id)->where('status', 'Disetujui')->lockForUpdate()->value('category') : null;
                $category ??= 'umum';
                abort_unless($fares->has($category), 409, 'Tarif belum tersedia.');
                $tickets[] = ['code' => (string) Str::uuid(), 'name' => $name, 'passenger_id' => $id, 'category' => $category, 'fare' => $fares[$category]];
            }
            $id = DB::table('pesanan')->insertGetId([
                'user_id' => $userId, 'schedule_id' => $schedule->id, 'service_date' => $data['service_date'],
                'trip_id' => $trip?->id, 'origin_id' => $data['origin_id'], 'destination_id' => $data['destination_id'],
                'request_key' => $data['request_key'], 'request_hash' => $fingerprint, 'total' => array_sum(array_column($tickets, 'fare')),
            ]);
            foreach ($tickets as $ticket) {
                DB::table('tiket')->insert([...$ticket, 'order_id' => $id, 'payment_method' => $data['payment_method'] ?? 'cash']);
            }
            return $id;
        }, 5);
    }

    public function arrive(object $trip, $stops, int $position): void
    {
        $orders = DB::table('pesanan')->select('id')->where('trip_id', $trip->id);
        $reached = $stops->where('urutan', '<=', $position)->pluck('id');
        $passed = $stops->where('urutan', '<', $position)->pluck('id');
        DB::table('tiket')->where('status', 'boarded')->whereIn('order_id', (clone $orders)->whereIn('destination_id', $reached))
            ->update(['status' => 'completed', 'completed_at' => now()]);
        DB::table('tiket')->where('status', 'reserved')->whereIn('order_id', $orders->whereIn('origin_id', $passed))
            ->update(['status' => 'expired']);
        DB::table('tiket')->where('status', 'expired')->where('payment_status', 'pending')->whereIn('order_id', DB::table('pesanan')->select('id')->where('trip_id', $trip->id))->update(['payment_status' => 'void']);
    }
}
