<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\TicketService;

class AdminScheduleController extends Controller
{
    private const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

    private function validateSchedule(array $body, string $id): array
    {
        $routeId = trim((string) ($body['route_id'] ?? ''));
        $vehicleId = trim((string) ($body['vehicle_id'] ?? ''));
        $driverId = filter_var($body['driver_id'] ?? null, FILTER_VALIDATE_INT);
        $departure = (string) ($body['departure_time'] ?? '');
        $arrival = (string) ($body['arrival_time'] ?? '');
        $status = $body['status'] ?? 'Draf';
        $days = is_array($body['days'] ?? null) ? array_values(array_unique($body['days'])) : [];

        if (!preg_match('/^[A-Z0-9][A-Z0-9-]{0,23}$/', $id)) {
            abort(400, 'Kode jadwal tidak valid.');
        }

        if ($routeId === '' || $vehicleId === '' || $driverId === false || $driverId < 1) {
            abort(400, 'Rute, kendaraan, dan sopir wajib dipilih.');
        }

        if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $departure) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $arrival)) {
            abort(400, 'Format jam tidak valid.');
        }

        if ($departure >= $arrival) {
            abort(400, 'Jam tiba harus setelah jam keberangkatan.');
        }

        if (empty($days) || collect($days)->contains(fn ($d) => !in_array($d, self::DAYS, true))) {
            abort(400, 'Pilih minimal satu hari operasional.');
        }

        if (!in_array($status, ['Draf', 'Aktif'], true)) {
            abort(400, 'Status jadwal tidak valid.');
        }

        return [
            'id' => $id,
            'route_id' => $routeId,
            'vehicle_id' => $vehicleId,
            'driver_id' => (int) $driverId,
            'departure' => $departure,
            'arrival' => $arrival,
            'status' => $status,
            'days' => $days,
        ];
    }

    private function readSchedules(?string $id = null): array
    {
        $query = DB::table('jadwal as j')
            ->join('rute as r', 'r.id', '=', 'j.route_id')
            ->join('kendaraan as k', 'k.id', '=', 'j.vehicle_id')
            ->join('users as u', 'u.id', '=', 'j.driver_id')
            ->leftJoin('jadwal_hari as h', 'h.schedule_id', '=', 'j.id')
            ->where('j.active', true)
            ->orderBy('j.departure_time')
            ->orderBy('j.id')
            ->orderBy('h.day')
            ->select(
                'j.id',
                'j.route_id',
                'j.vehicle_id',
                'j.driver_id',
                'j.departure_time',
                'j.arrival_time',
                'j.status',
                'r.name as route_name',
                'k.name as vehicle_name',
                'k.plate_number',
                'u.name as driver_name',
                'h.day as operating_day'
            );

        if ($id !== null) {
            $query->where('j.id', $id);
        }

        $result = [];
        foreach ($query->get() as $row) {
            if (!isset($result[$row->id])) {
                $result[$row->id] = [
                    'id' => $row->id,
                    'route_id' => $row->route_id,
                    'vehicle_id' => $row->vehicle_id,
                    'driver_id' => (int) $row->driver_id,
                    'route_name' => $row->route_name,
                    'vehicle_name' => $row->vehicle_name,
                    'plate_number' => $row->plate_number,
                    'driver_name' => $row->driver_name,
                    'departure_time' => substr((string) $row->departure_time, 0, 5),
                    'arrival_time' => substr((string) $row->arrival_time, 0, 5),
                    'status' => $row->status,
                    'days' => [],
                ];
            }
            if ($row->operating_day) {
                $result[$row->id]['days'][] = $row->operating_day;
            }
        }

        return array_values($result);
    }

    private function saveSchedule(array $body, string $id, bool $editing): array
    {
        $schedule = $this->validateSchedule($body, $id);

        try {
            return DB::transaction(function () use ($schedule, $id, $editing) {
                $route = DB::table('rute')
                    ->where('id', $schedule['route_id'])
                    ->where('active', true)
                    ->lockForUpdate()
                    ->first(['id', 'status']);

                if (!$route) {
                    abort(400, 'Rute tidak ditemukan atau nonaktif.');
                }

                if ($schedule['status'] === 'Aktif' && $route->status !== 'Aktif') {
                    abort(409, 'Rute masih berstatus draf.');
                }

                $vehicle = DB::table('kendaraan')
                    ->where('id', $schedule['vehicle_id'])
                    ->where('active', true)
                    ->lockForUpdate()
                    ->first(['id', 'status']);

                if (!$vehicle) {
                    abort(400, 'Kendaraan tidak tersedia.');
                }

                if ($vehicle->status === 'Perawatan') {
                    abort(409, 'Kendaraan sedang dalam perawatan.');
                }

                $driver = DB::table('users')
                    ->where('id', $schedule['driver_id'])
                    ->where('role', 'sopir')
                    ->where('status', 'aktif')
                    ->lockForUpdate()
                    ->first(['id']);

                if (!$driver) {
                    abort(400, 'Akun sopir tidak tersedia atau nonaktif.');
                }

                if ($editing) {
                    $existing = DB::table('jadwal')
                        ->where('id', $id)
                        ->where('active', true)
                        ->lockForUpdate()
                        ->exists();

                    abort_if(TicketService::hasOpenTickets('j.id', $id), 409, 'Jadwal masih memiliki tiket aktif.');
                    if (!$existing) {
                        abort(404, 'Jadwal tidak ditemukan.');
                    }
                }

                $conflict = DB::table('jadwal as j')
                    ->join('jadwal_hari as h', 'h.schedule_id', '=', 'j.id')
                    ->where('j.active', true)
                    ->where('j.id', '!=', $id)
                    ->where(function ($q) use ($schedule) {
                        $q->where('j.driver_id', $schedule['driver_id'])
                          ->orWhere('j.vehicle_id', $schedule['vehicle_id']);
                    })
                    ->where('j.departure_time', '<', $schedule['arrival'])
                    ->where('j.arrival_time', '>', $schedule['departure'])
                    ->whereIn('h.day', $schedule['days'])
                    ->lockForUpdate()
                    ->first(['j.id', 'j.driver_id', 'j.vehicle_id']);

                if ($conflict) {
                    $reason = ((int) $conflict->driver_id === $schedule['driver_id']) ? 'Sopir' : 'Kendaraan';
                    abort(409, "{$reason} sudah memiliki jadwal pada waktu tersebut.");
                }

                if ($editing) {
                    DB::table('jadwal')->where('id', $id)->update([
                        'route_id' => $schedule['route_id'],
                        'vehicle_id' => $schedule['vehicle_id'],
                        'driver_id' => $schedule['driver_id'],
                        'departure_time' => $schedule['departure'],
                        'arrival_time' => $schedule['arrival'],
                        'status' => $schedule['status'],
                        'updated_at' => now(),
                    ]);

                    DB::table('jadwal_hari')->where('schedule_id', $id)->delete();
                } else {
                    DB::table('jadwal')->insert([
                        'id' => $id,
                        'route_id' => $schedule['route_id'],
                        'vehicle_id' => $schedule['vehicle_id'],
                        'driver_id' => $schedule['driver_id'],
                        'departure_time' => $schedule['departure'],
                        'arrival_time' => $schedule['arrival'],
                        'status' => $schedule['status'],
                        'active' => true,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                foreach ($schedule['days'] as $day) {
                    DB::table('jadwal_hari')->insert([
                        'schedule_id' => $id,
                        'day' => $day,
                    ]);
                }

                return $this->readSchedules($id)[0];
            });
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                abort(409, 'Kode jadwal sudah digunakan.');
            }
            throw $e;
        }
    }

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->readSchedules()]);
    }

    public function show(string $id): JsonResponse
    {
        $rows = $this->readSchedules($id);
        if (empty($rows)) {
            return response()->json(['message' => 'Jadwal tidak ditemukan.'], 404);
        }

        return response()->json(['data' => $rows[0]]);
    }

    public function store(Request $request): JsonResponse
    {
        $id = strtoupper(trim((string) $request->input('id', '')));
        $schedule = $this->saveSchedule($request->all(), $id, false);

        return response()->json([
            'message' => 'Jadwal berhasil ditambahkan.',
            'data' => $schedule,
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $schedule = $this->saveSchedule($request->all(), $id, true);

        return response()->json([
            'message' => 'Jadwal berhasil diperbarui.',
            'data' => $schedule,
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        $affected = DB::transaction(function () use ($id) {
            $row = DB::table('jadwal')->where('id', $id)->where('active', true);
            if (! (clone $row)->lockForUpdate()->first()) {
                return 0;
            }
            abort_if(TicketService::hasOpenTickets('j.id', $id), 409, 'Penugasan masih memiliki tiket aktif.');
            return $row->update(['active' => false, 'updated_at' => now()]);
        }, 3);

        if ($affected === 0) {
            return response()->json(['message' => 'Jadwal tidak ditemukan.'], 404);
        }

        return response()->json(['message' => 'Jadwal berhasil dinonaktifkan.']);
    }
}
