<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminStopController extends Controller
{
    private function formatStop(object $row): array
    {
        return [
            'id' => $row->id,
            'name' => $row->name,
            'type' => $row->type,
            'area' => $row->area,
            'address' => $row->address ?: '',
            'lat' => $row->lat === null ? '' : (float) $row->lat,
            'lng' => $row->lng === null ? '' : (float) $row->lng,
            'verified' => (bool) $row->verified,
            'facilities' => json_decode($row->facilities ?? '[]', true),
            'photo_url' => $row->photo_url,
        ];
    }

    private function validateInput(array $body): ?array
    {
        $name = $body['name'] ?? null;
        $type = $body['type'] ?? null;
        $area = $body['area'] ?? null;
        $address = $body['address'] ?? null;
        $lat = $body['lat'] ?? null;
        $lng = $body['lng'] ?? null;

        if (!is_string($name) || trim($name) === '' || mb_strlen(trim($name)) > 100) {
            return null;
        }
        if (!in_array($type, ['Terminal bus', 'Halte portabel'], true)) {
            return null;
        }
        if (!in_array($area, ['Banyumas', 'Purbalingga'], true)) {
            return null;
        }
        if ($address !== null && (!is_string($address) || mb_strlen($address) > 500)) {
            return null;
        }

        $noLat = $lat === '' || $lat === null;
        $noLng = $lng === '' || $lng === null;
        if ($noLat !== $noLng) {
            return null;
        }

        $latitude = $noLat ? null : (is_numeric($lat) ? (float) $lat : INF);
        $longitude = $noLng ? null : (is_numeric($lng) ? (float) $lng : INF);

        if (!$noLat && (!is_finite($latitude) || !is_finite($longitude) || $latitude < -90 || $latitude > 90 || $longitude < -180 || $longitude > 180)) {
            return null;
        }

        $extra = validator($body, [
            'facilities' => 'sometimes|array|list|max:30', 'facilities.*' => 'required|string|max:100|distinct',
            'photo_url' => 'sometimes|nullable|url:https|max:1000', 'verified' => 'sometimes|boolean',
        ]);
        if ($extra->fails() || (!empty($body['verified']) && $noLat)) {
            return null;
        }
        $metadata = $extra->validated();
        if (isset($metadata['facilities'])) {
            $metadata['facilities'] = json_encode($metadata['facilities'], JSON_THROW_ON_ERROR);
        }
        return [
            ...$metadata,
            'name' => trim($name),
            'type' => $type,
            'area' => $area,
            'address' => $address ?: '',
            'lat' => $latitude,
            'lng' => $longitude,
        ];
    }

    private function findStop(string $id): ?array
    {
        $row = DB::table('halte')
            ->where('id', $id)
            ->where('active', true)
            ->first(['id', 'name', 'type', 'area', 'address', 'lat', 'lng', 'verified', 'facilities', 'photo_url']);

        return $row ? $this->formatStop($row) : null;
    }

    public function index(): JsonResponse
    {
        $rows = DB::table('halte')
            ->where('active', true)
            ->orderBy('id')
            ->get(['id', 'name', 'type', 'area', 'address', 'lat', 'lng', 'verified', 'facilities', 'photo_url']);

        return response()->json([
            'data' => $rows->map(fn ($row) => $this->formatStop($row))->values(),
        ]);
    }

    public function show(string $id): JsonResponse
    {
        $stop = $this->findStop($id);
        if (!$stop) {
            return response()->json(['message' => 'Halte tidak ditemukan'], 404);
        }

        return response()->json(['data' => $stop]);
    }

    public function store(Request $request): JsonResponse
    {
        $body = $request->all();
        $values = $this->validateInput($body);
        $id = $body['id'] ?? null;

        if (!$values || !is_string($id) || !preg_match('/^HLT-[A-Z0-9]{8}$/', $id)) {
            return response()->json(['message' => 'Data halte tidak valid'], 400);
        }

        DB::table('halte')->insert([
            'id' => $id,
            ...$values,
            'verified' => $values['verified'] ?? false,
            'active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json([
            'message' => 'Halte berhasil ditambahkan',
            'data' => $this->findStop($id),
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $values = $this->validateInput($request->all());
        if (!$values) {
            return response()->json(['message' => 'Data halte tidak valid'], 400);
        }

        $exists = DB::table('halte')->where('id', $id)->where('active', true)->exists();
        if (!$exists) {
            return response()->json(['message' => 'Halte tidak ditemukan'], 404);
        }

        DB::table('halte')
            ->where('id', $id)
            ->where('active', true)
            ->update([
                ...$values,
                'verified' => $values['verified'] ?? false,
                'updated_at' => now(),
            ]);

        return response()->json([
            'message' => 'Halte berhasil diperbarui',
            'data' => $this->findStop($id),
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $stop = DB::table('halte')
                ->where('id', $id)
                ->where('active', true)
                ->lockForUpdate()
                ->first(['id']);

            if (!$stop) {
                return response()->json(['message' => 'Halte tidak ditemukan'], 404);
            }

            $routes = DB::table('rute_halte as rh')
                ->join('rute as r', 'r.id', '=', 'rh.route_id')
                ->where('rh.stop_id', $id)
                ->where('r.active', true)
                ->get(['r.id', 'r.name']);

            if ($routes->isNotEmpty()) {
                return response()->json([
                    'message' => 'Halte masih digunakan oleh rute: '.$routes->pluck('name')->implode(', '),
                ], 409);
            }

            DB::table('halte')->where('id', $id)->update([
                'active' => false,
                'updated_at' => now(),
            ]);

            return response()->json(['message' => 'Halte berhasil dinonaktifkan']);
        });
    }
}
