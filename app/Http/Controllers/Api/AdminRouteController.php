<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\TicketService;

class AdminRouteController extends Controller
{
    private function validateRoute(array $body, mixed $id): array
    {
        $name = is_string($body['name'] ?? null) ? trim($body['name']) : '';
        $area = is_string($body['area'] ?? null) ? trim($body['area']) : '';

        if (!is_string($id) || !preg_match('/^[A-Z0-9][A-Z0-9-]{0,23}$/', $id)) {
            abort(400, 'Kode rute tidak valid.');
        }

        if ($name === '' || mb_strlen($name) > 100 || $area === '' || mb_strlen($area) > 100) {
            abort(400, 'Nama dan wilayah rute wajib diisi, maksimal 100 karakter.');
        }

        if (!in_array($body['direction'] ?? null, ['Pergi', 'Pulang'], true)) {
            abort(400, 'Arah perjalanan tidak valid.');
        }

        $rawDuration = $body['duration'] ?? null;
        $duration = ($rawDuration === '' || $rawDuration === null) ? null : filter_var($rawDuration, FILTER_VALIDATE_INT);

        if ($rawDuration !== '' && $rawDuration !== null && ($duration === false || $duration < 1 || $duration > 1440)) {
            abort(400, 'Durasi harus antara 1 dan 1440 menit.');
        }

        $status = $body['status'] ?? 'Draf';
        if (!in_array($status, ['Draf', 'Aktif'], true)) {
            abort(400, 'Status rute tidak valid.');
        }

        $stopIds = $body['stopIds'] ?? null;
        if (
            !is_array($stopIds)
            || count($stopIds) < 2
            || count($stopIds) > 500
            || collect($stopIds)->contains(fn ($s) => !is_string($s) || $s === '' || strlen($s) > 24)
            || count(array_unique(array_map('strtoupper', $stopIds))) !== count($stopIds)
        ) {
            abort(400, 'Pilih minimal dua halte berbeda dengan urutan yang valid.');
        }

        return [
            'id' => $id,
            'name' => $name,
            'area' => $area,
            'direction' => $body['direction'],
            'duration' => $duration,
            'status' => $status,
            'stopIds' => array_values($stopIds),
        ];
    }

    private function readRoutes(?string $id = null): array
    {
        $query = DB::table('rute as r')
            ->leftJoin('rute_halte as rh', 'rh.route_id', '=', 'r.id')
            ->where('r.active', true)
            ->orderBy('r.id')
            ->orderBy('rh.urutan')
            ->select('r.id', 'r.name', 'r.area', 'r.direction', 'r.duration', 'r.status', 'rh.stop_id');

        if ($id !== null) {
            $query->where('r.id', $id);
        }

        $rows = $query->get();
        $result = [];

        foreach ($rows as $row) {
            if (!isset($result[$row->id])) {
                $result[$row->id] = [
                    'id' => $row->id,
                    'name' => $row->name,
                    'area' => $row->area,
                    'direction' => $row->direction,
                    'duration' => $row->duration ?? '',
                    'status' => $row->status,
                    'stopIds' => [],
                ];
            }
            if ($row->stop_id !== null) {
                $result[$row->id]['stopIds'][] = $row->stop_id;
            }
        }

        return array_values($result);
    }

    private function saveRoute(array $body, mixed $id, bool $editing): array
    {
        $route = $this->validateRoute($body, $id);

        try {
            return DB::transaction(function () use ($route, $id, $editing) {
                if ($editing) {
                    $exists = DB::table('rute')
                        ->where('id', $id)
                        ->where('active', true)
                        ->lockForUpdate()
                        ->exists();

                    if (!$exists) {
                        abort(404, 'Rute tidak ditemukan.');
                    }

                    $oldStops = DB::table('rute_halte')->where('route_id', $id)->orderBy('urutan')->pluck('stop_id')->all();
                    if ($oldStops !== $route['stopIds'] && TicketService::hasOpenTickets('j.route_id', $id)) {
                        abort(409, 'Urutan halte masih digunakan oleh tiket aktif.');
                    }
                    if ($route['status'] === 'Draf') {
                        $inUse = DB::table('jadwal')
                            ->where('route_id', $id)
                            ->where('active', true)
                            ->where('status', 'Aktif')
                            ->lockForUpdate()
                            ->exists();

                        if ($inUse) {
                            abort(409, 'Rute masih digunakan oleh jadwal aktif.');
                        }
                    }
                }

                $stops = DB::table('halte')
                    ->where('active', true)
                    ->whereIn('id', $route['stopIds'])
                    ->lockForUpdate()
                    ->pluck('id')
                    ->all();

                if (count($stops) !== count($route['stopIds']) || count(array_diff($route['stopIds'], $stops)) > 0) {
                    abort(400, 'Ada halte yang tidak ditemukan atau sudah nonaktif.');
                }

                if ($editing) {
                    DB::table('rute')->where('id', $id)->update([
                        'name' => $route['name'],
                        'area' => $route['area'],
                        'direction' => $route['direction'],
                        'duration' => $route['duration'],
                        'status' => $route['status'],
                        'updated_at' => now(),
                    ]);

                    DB::table('rute_halte')->where('route_id', $id)->delete();
                } else {
                    DB::table('rute')->insert([
                        'id' => $id,
                        'name' => $route['name'],
                        'area' => $route['area'],
                        'direction' => $route['direction'],
                        'duration' => $route['duration'],
                        'status' => $route['status'],
                        'active' => true,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                foreach ($route['stopIds'] as $index => $stopId) {
                    DB::table('rute_halte')->insert([
                        'route_id' => $id,
                        'stop_id' => $stopId,
                        'urutan' => $index + 1,
                    ]);
                }

                return $this->readRoutes($id)[0];
            });
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                abort(409, 'Kode rute sudah digunakan, termasuk rute nonaktif.');
            }
            throw $e;
        }
    }

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->readRoutes()]);
    }

    public function show(string $id): JsonResponse
    {
        $routes = $this->readRoutes($id);
        if (empty($routes)) {
            return response()->json(['message' => 'Rute tidak ditemukan.'], 404);
        }

        return response()->json(['data' => $routes[0]]);
    }

    public function store(Request $request): JsonResponse
    {
        $route = $this->saveRoute($request->all(), $request->input('id'), false);

        return response()->json([
            'message' => 'Rute berhasil ditambahkan',
            'data' => $route,
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $body = $request->all();
        if (isset($body['id']) && $body['id'] !== $id) {
            return response()->json(['message' => 'Kode rute tidak dapat diubah.'], 400);
        }

        $route = $this->saveRoute($body, $id, true);

        return response()->json([
            'message' => 'Rute berhasil diperbarui',
            'data' => $route,
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        if (in_array(strtoupper($id), ['K1-P', 'K1-K'], true)) {
            return response()->json([
                'message' => 'Rute bawaan masih digunakan oleh jadwal demo.',
            ], 409);
        }

        $affected = DB::transaction(function () use ($id) {
            $row = DB::table('rute')->where('id', $id)->where('active', true);
            if (! (clone $row)->lockForUpdate()->first()) {
                return 0;
            }
            abort_if(TicketService::hasOpenTickets('j.route_id', $id), 409, 'Penugasan masih memiliki tiket aktif.');
            return $row->update(['active' => false, 'updated_at' => now()]);
        }, 3);

        if ($affected === 0) {
            return response()->json(['message' => 'Rute tidak ditemukan.'], 404);
        }

        return response()->json(['message' => 'Rute berhasil dinonaktifkan']);
    }
}
