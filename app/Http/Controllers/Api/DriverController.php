<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\TicketService;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DriverController extends Controller
{
    private const WEEKDAYS_ID = [
        1 => 'Senin',
        2 => 'Selasa',
        3 => 'Rabu',
        4 => 'Kamis',
        5 => 'Jumat',
        6 => 'Sabtu',
        7 => 'Minggu',
    ];

    private function todayWib(): array
    {
        $now = CarbonImmutable::now('Asia/Jakarta');

        return [
            'service_date' => $now->format('Y-m-d'),
            'day' => self::WEEKDAYS_ID[$now->dayOfWeekIso],
        ];
    }

    private function lockDriver(int $driverId): void
    {
        $exists = DB::table('users')
            ->where('id', $driverId)
            ->where('role', 'sopir')
            ->where('status', 'aktif')
            ->lockForUpdate()
            ->exists();

        if (!$exists) {
            abort(403, 'Akun sopir tidak aktif.');
        }
    }

    private function getStops(string $routeId): array
    {
        return DB::table('rute_halte as rh')
            ->join('halte as h', 'h.id', '=', 'rh.stop_id')
            ->where('rh.route_id', $routeId)
            ->orderBy('rh.urutan')
            ->get(['h.id', 'h.name', 'h.address', 'h.lat', 'h.lng', 'rh.urutan'])
            ->all();
    }

    private function tripBaseQuery()
    {
        return DB::table('perjalanan as p')
            ->join('rute as r', 'r.id', '=', 'p.route_id')
            ->join('kendaraan as k', 'k.id', '=', 'p.vehicle_id')
            ->leftJoin('halte as h', 'h.id', '=', 'p.last_stop_id')
            ->select(
                'p.*',
                'r.name as route_name',
                'k.name as vehicle_name',
                'k.plate_number',
                'h.name as last_stop_name', 'k.capacity'
            )->selectSub(TicketService::onboard(), 'passengers');
    }

    private function findTrip(int|string $id): ?object
    {
        return $this->tripBaseQuery()->where('p.id', $id)->first();
    }

    private function lockTrip(int|string $id, int $driverId): object
    {
        $trip = DB::table('perjalanan')
            ->where('id', $id)
            ->where('driver_id', $driverId)
            ->lockForUpdate()
            ->first();

        if (!$trip) {
            abort(404, 'Perjalanan tidak ditemukan.');
        }

        if ($trip->status !== 'Berjalan') {
            abort(409, 'Perjalanan sudah selesai.');
        }

        return $trip;
    }

    public function schedules(Request $request): JsonResponse
    {
        $date = $this->todayWib();
        $user = $request->attributes->get('smartstop_user');

        $rows = DB::table('jadwal as j')
            ->join('jadwal_hari as jh', 'jh.schedule_id', '=', 'j.id')
            ->join('rute as r', 'r.id', '=', 'j.route_id')
            ->join('kendaraan as k', 'k.id', '=', 'j.vehicle_id')
            ->leftJoin('perjalanan as p', function ($join) use ($date) {
                $join->on('p.schedule_id', '=', 'j.id')
                    ->where('p.service_date', '=', $date['service_date']);
            })
            ->where('j.driver_id', $user->id)
            ->where('j.active', true)
            ->where('j.status', 'Aktif')
            ->where('jh.day', $date['day'])
            ->orderBy('j.departure_time')
            ->get([
                'j.id',
                'j.route_id',
                'j.vehicle_id',
                'r.name as route_name',
                'k.name as vehicle_name',
                'k.plate_number',
                'j.departure_time',
                'j.arrival_time',
                'p.id as trip_id',
                'p.status as trip_status',
            ])
            ->map(function ($row) {
                $row->departure_time = substr((string) $row->departure_time, 0, 5);
                $row->arrival_time = substr((string) $row->arrival_time, 0, 5);
                return $row;
            });

        return response()
            ->json([
                'service_date' => $date['service_date'],
                'day' => $date['day'],
                'data' => $rows,
            ])
            ->header('Cache-Control', 'private, no-store');
    }

    public function scheduleDetail(Request $request, string $id): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');

        $schedule = DB::table('jadwal as j')
            ->join('rute as r', 'r.id', '=', 'j.route_id')
            ->join('kendaraan as k', 'k.id', '=', 'j.vehicle_id')
            ->where('j.id', $id)
            ->where('j.driver_id', $user->id)
            ->where('j.active', true)
            ->where('j.status', 'Aktif')
            ->first(['j.*', 'r.name as route_name', 'k.name as vehicle_name', 'k.plate_number']);

        if (!$schedule) {
            return response()->json(['message' => 'Jadwal tugas tidak ditemukan.'], 404);
        }

        $days = DB::table('jadwal_hari')->where('schedule_id', $schedule->id)->pluck('day')->all();
        $stops = $this->getStops($schedule->route_id);

        return response()
            ->json([
                'data' => array_merge((array) $schedule, [
                    'days' => $days,
                    'stops' => $stops,
                ]),
            ])
            ->header('Cache-Control', 'private, no-store');
    }

    public function trips(Request $request): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');

        $rows = $this->tripBaseQuery()
            ->where('p.driver_id', $user->id)
            ->orderByRaw("CASE p.status WHEN 'Berjalan' THEN 1 WHEN 'Selesai' THEN 2 ELSE 3 END")
            ->orderByDesc('p.started_at')
            ->orderByDesc('p.id')
            ->limit(50)
            ->get();

        return response()
            ->json(['data' => $rows])
            ->header('Cache-Control', 'private, no-store');
    }

    public function startTrip(Request $request): JsonResponse
    {
        $scheduleId = strtoupper(trim((string) $request->input('schedule_id', '')));
        if ($scheduleId === '') {
            return response()->json(['message' => 'Kode jadwal wajib diisi.'], 400);
        }

        $user = $request->attributes->get('smartstop_user');

        try {
            $stored = DB::transaction(function () use ($scheduleId, $user) {
                $this->lockDriver((int) $user->id);
                $date = $this->todayWib();

                $schedule = DB::table('jadwal')
                    ->where('id', $scheduleId)
                    ->where('driver_id', $user->id)
                    ->where('active', true)
                    ->where('status', 'Aktif')
                    ->lockForUpdate()
                    ->first();

                if (!$schedule) {
                    abort(404, 'Jadwal aktif tidak ditemukan.');
                }

                $validDay = DB::table('jadwal_hari')
                    ->where('schedule_id', $schedule->id)
                    ->where('day', $date['day'])
                    ->exists();

                if (!$validDay) {
                    abort(409, 'Jadwal tidak berlaku pada hari ini.');
                }

                $vehicle = DB::table('kendaraan')
                    ->where('id', $schedule->vehicle_id)
                    ->lockForUpdate()
                    ->first();

                if (!$vehicle || !$vehicle->active || $vehicle->status !== 'Tersedia') {
                    abort(409, 'Kendaraan tidak tersedia.');
                }

                $routeExists = DB::table('rute')
                    ->where('id', $schedule->route_id)
                    ->where('active', true)
                    ->where('status', 'Aktif')
                    ->lockForUpdate()
                    ->exists();

                if (!$routeExists) {
                    abort(409, 'Rute belum aktif.');
                }

                $ongoing = DB::table('perjalanan')
                    ->where('status', 'Berjalan')
                    ->where(function ($q) use ($user, $schedule) {
                        $q->where('driver_id', $user->id)
                          ->orWhere('vehicle_id', $schedule->vehicle_id);
                    })
                    ->lockForUpdate()
                    ->exists();

                if ($ongoing) {
                    abort(409, 'Sopir atau kendaraan masih memiliki perjalanan aktif.');
                }

                $stops = $this->getStops($schedule->route_id);
                if (count($stops) < 2) {
                    abort(409, 'Rute belum memiliki halte yang lengkap.');
                }

                $tripId = DB::table('perjalanan')->insertGetId([
                    'schedule_id' => $schedule->id,
                    'route_id' => $schedule->route_id,
                    'vehicle_id' => $schedule->vehicle_id,
                    'driver_id' => $user->id,
                    'service_date' => $date['service_date'],
                    'status' => 'Berjalan',
                    'last_stop_id' => $stops[0]->id,
                    'started_at' => now(),
                ]);

                DB::table('kendaraan')
                    ->where('id', $schedule->vehicle_id)
                    ->update(['status' => 'Beroperasi', 'updated_at' => now()]);

                DB::table('pesanan')->where('schedule_id', $schedule->id)->where('service_date', $date['service_date'])->whereNull('trip_id')->update(['trip_id' => $tripId]);
                return $this->findTrip($tripId);
            });
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                return response()->json(['message' => 'Jadwal tersebut sudah dijalankan pada tanggal ini.'], 409);
            }
            if (in_array($e->errorInfo[1] ?? null, [1205, 1213], true)) {
                return response()->json(['message' => 'Data sedang digunakan. Silakan coba kembali.'], 409);
            }
            throw $e;
        }

        return response()
            ->json([
                'message' => 'Perjalanan berhasil dimulai.',
                'data' => $stored,
            ], 201)
            ->header('Cache-Control', 'private, no-store');
    }

    public function updateStop(Request $request, string $id): JsonResponse
    {
        $stopId = strtoupper(trim((string) $request->input('stop_id', '')));
        if ($stopId === '') {
            return response()->json(['message' => 'Kode halte wajib diisi.'], 400);
        }

        $user = $request->attributes->get('smartstop_user');

        $stored = DB::transaction(function () use ($id, $stopId, $user) {
            $this->lockDriver((int) $user->id);
            $trip = $this->lockTrip($id, (int) $user->id);

            DB::table('rute')->where('id', $trip->route_id)->lockForUpdate()->first(['id']);
            $stops = collect($this->getStops($trip->route_id));

            $current = $stops->firstWhere('id', $trip->last_stop_id);
            $next = $stops->firstWhere('id', $stopId);

            if (!$next) {
                abort(400, 'Halte tidak termasuk dalam rute perjalanan.');
            }

            if ($trip->last_stop_id && !$current) {
                abort(409, 'Data halte perjalanan telah berubah.');
            }

            if ($current && $next->urutan < $current->urutan) {
                abort(409, 'Posisi halte tidak boleh mundur.');
            }

            app(TicketService::class)->arrive($trip, $stops, $next->urutan);
            if ($trip->last_stop_id !== $next->id || $trip->reported_at === null) {
                DB::table('perjalanan')->where('id', $trip->id)->update([
                    'last_stop_id' => $next->id,
                    'reported_at' => now(),
                ]);
            }

            return $this->findTrip($trip->id);
        });

        return response()
            ->json([
                'message' => 'Posisi halte berhasil diperbarui.',
                'data' => $stored,
            ])
            ->header('Cache-Control', 'private, no-store');
    }

    public function ticket(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['code' => 'required|uuid', 'confirm_cash' => 'sometimes|boolean', 'confirm_boarding' => 'sometimes|boolean']);
        $user = $request->attributes->get('smartstop_user');
        $result = DB::transaction(function () use ($id, $user, $data) {
            $trip = $this->lockTrip($id, $user->id);
            $ticket = DB::table('tiket as t')->join('pesanan as o', 'o.id', '=', 't.order_id')
                ->where('o.trip_id', $trip->id)->where('t.code', $data['code'])->lockForUpdate()
                ->first(['t.code', 't.name', 't.status', 't.payment_status', 't.payment_method', 't.fare', 'o.origin_id']);
            abort_unless($ticket, 404, 'Tiket tidak ditemukan pada perjalanan ini.');
            if ($ticket->status !== 'boarded') {
                abort_unless($ticket->status === 'reserved' && $ticket->origin_id === $trip->last_stop_id, 409, 'Status atau halte asal tiket tidak sesuai.');
                $confirm = ($data['confirm_boarding'] ?? false) || ($data['confirm_cash'] ?? false);
                if ($confirm) {
                    if ($ticket->payment_method === 'midtrans') {
                        abort_unless($ticket->payment_status === 'paid', 409, 'Pembayaran online belum terverifikasi lunas.');
                    } else {
                        abort_unless($data['confirm_cash'] ?? false, 422, 'Konfirmasi penerimaan tunai diperlukan.');
                    }
                    $capacity = DB::table('kendaraan')->where('id', $trip->vehicle_id)->lockForUpdate()->value('capacity');
                    abort_if($this->findTrip($trip->id)->passengers >= $capacity, 409, 'Bus sudah penuh.');
                    DB::table('tiket')->where('code', $ticket->code)->update(['status' => 'boarded', 'payment_status' => 'paid', 'boarded_at' => now()]);
                    $ticket->status = 'boarded';
                    $ticket->payment_status = 'paid';
                }
            }
            return $ticket;
        }, 3);
        return response()->json(['data' => $result])->header('Cache-Control', 'private, no-store');
    }

    public function finishTrip(Request $request, string $id): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');

        $stored = DB::transaction(function () use ($id, $user) {
            $this->lockDriver((int) $user->id);
            $trip = $this->lockTrip($id, (int) $user->id);

            DB::table('kendaraan')->where('id', $trip->vehicle_id)->lockForUpdate()->first(['id']);
            DB::table('rute')->where('id', $trip->route_id)->lockForUpdate()->first(['id']);

            $stops = $this->getStops($trip->route_id);
            $lastStop = end($stops);

            if (!$lastStop || $trip->last_stop_id !== $lastStop->id) {
                abort(409, 'Perjalanan belum mencapai halte tujuan akhir.');
            }

            DB::table('perjalanan')->where('id', $trip->id)->update([
                'status' => 'Selesai',
                'finished_at' => now(),
            ]);

            DB::table('kendaraan')
                ->where('id', $trip->vehicle_id)
                ->where('active', true)
                ->where('status', 'Beroperasi')
                ->update([
                    'status' => 'Tersedia',
                    'updated_at' => now(),
                ]);

            return $this->findTrip($trip->id);
        });

        return response()
            ->json([
                'message' => 'Perjalanan berhasil diselesaikan.',
                'data' => $stored,
            ])
            ->header('Cache-Control', 'private, no-store');
    }
}
