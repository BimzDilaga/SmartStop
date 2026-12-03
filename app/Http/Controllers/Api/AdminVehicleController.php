<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\TicketService;

class AdminVehicleController extends Controller
{
    private function validateVehicle(array $body): array
    {
        $name = trim((string) ($body['name'] ?? ''));
        $plate = preg_replace('/\s+/', ' ', strtoupper(trim((string) ($body['plate_number'] ?? ''))));
        $capacity = filter_var($body['capacity'] ?? null, FILTER_VALIDATE_INT);
        $status = $body['status'] ?? 'Tersedia';

        if ($name === '' || mb_strlen($name) > 100) {
            abort(400, 'Nama kendaraan tidak valid.');
        }

        if ($plate === '' || strlen($plate) > 20) {
            abort(400, 'Nomor polisi tidak valid.');
        }

        if ($capacity === false || $capacity < 1 || $capacity > 200) {
            abort(400, 'Kapasitas harus antara 1 sampai 200.');
        }

        if (!in_array($status, ['Tersedia', 'Beroperasi', 'Perawatan'], true)) {
            abort(400, 'Status kendaraan tidak valid.');
        }

        return [
            'name' => $name,
            'plate_number' => $plate,
            'capacity' => (int) $capacity,
            'status' => $status,
        ];
    }

    private function findVehicle(string $id): ?object
    {
        return DB::table('kendaraan')
            ->where('id', $id)
            ->where('active', true)
            ->first(['id', 'name', 'plate_number', 'capacity', 'status', 'active']);
    }

    public function index(): JsonResponse
    {
        $rows = DB::table('kendaraan')
            ->where('active', true)
            ->orderBy('id')
            ->get(['id', 'name', 'plate_number', 'capacity', 'status', 'active']);

        return response()->json(['data' => $rows]);
    }

    public function show(string $id): JsonResponse
    {
        $vehicle = $this->findVehicle($id);
        if (!$vehicle) {
            return response()->json(['message' => 'Kendaraan tidak ditemukan.'], 404);
        }

        return response()->json(['data' => $vehicle]);
    }

    public function store(Request $request): JsonResponse
    {
        $id = strtoupper(trim((string) $request->input('id', '')));
        if (!preg_match('/^[A-Z0-9][A-Z0-9-]{0,23}$/', $id)) {
            return response()->json(['message' => 'Kode kendaraan tidak valid.'], 400);
        }

        $values = $this->validateVehicle($request->all());

        try {
            DB::table('kendaraan')->insert([
                'id' => $id,
                'name' => $values['name'],
                'plate_number' => $values['plate_number'],
                'capacity' => $values['capacity'],
                'status' => $values['status'],
                'active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                return response()->json(['message' => 'Kode kendaraan atau nomor polisi sudah digunakan.'], 409);
            }
            throw $e;
        }

        return response()->json([
            'message' => 'Kendaraan berhasil ditambahkan.',
            'data' => $this->findVehicle($id),
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $values = $this->validateVehicle($request->all());

        if (!$this->findVehicle($id)) {
            return response()->json(['message' => 'Kendaraan tidak ditemukan.'], 404);
        }

        try {
            DB::transaction(function () use ($id, $values) {
                $row = DB::table('kendaraan')->where('id', $id)->where('active', true);
                $vehicle = (clone $row)->lockForUpdate()->first();
                abort_unless($vehicle, 404);
                if ($values['capacity'] < $vehicle->capacity || $values['status'] === 'Perawatan') {
                    abort_if(TicketService::hasOpenTickets('j.vehicle_id', $id), 409, 'Armada masih memiliki tiket aktif.');
                }
                $row->update([
                    'name' => $values['name'],
                    'plate_number' => $values['plate_number'],
                    'capacity' => $values['capacity'],
                    'status' => $values['status'],
                    'updated_at' => now(),
                ]);
            }, 3);
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                return response()->json(['message' => 'Kode kendaraan atau nomor polisi sudah digunakan.'], 409);
            }
            throw $e;
        }

        return response()->json([
            'message' => 'Kendaraan berhasil diperbarui.',
            'data' => $this->findVehicle($id),
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        $affected = DB::transaction(function () use ($id) {
            $row = DB::table('kendaraan')->where('id', $id)->where('active', true)->where('status', '!=', 'Beroperasi');
            if (! (clone $row)->lockForUpdate()->first()) {
                return 0;
            }
            abort_if(TicketService::hasOpenTickets('j.vehicle_id', $id), 409, 'Armada masih memiliki tiket aktif.');
            return $row->update(['active' => false, 'updated_at' => now()]);
        }, 3);

        if ($affected === 0) {
            if (!$this->findVehicle($id)) {
                return response()->json(['message' => 'Kendaraan tidak ditemukan.'], 404);
            }

            return response()->json([
                'message' => 'Kendaraan sedang beroperasi dan tidak dapat dinonaktifkan.',
            ], 409);
        }

        return response()->json(['message' => 'Kendaraan berhasil dinonaktifkan.']);
    }
}
