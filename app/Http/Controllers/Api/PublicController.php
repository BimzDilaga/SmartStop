<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicController extends Controller
{
    public function status(): JsonResponse
    {
        return response()->json([
            'message' => 'SmartStop API berjalan',
        ]);
    }

    public function testDb(): JsonResponse
    {
        try {
            $database = DB::connection()->getDatabaseName();
            DB::select('SELECT 1');

            return response()->json([
                'success' => true,
                'message' => 'Database berhasil terhubung',
                'database' => $database,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Database gagal terhubung',
            ], 500);
        }
    }

    public function halte(): JsonResponse
    {
        try {
            $rows = DB::table('halte')
                ->where('active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'type', 'area', 'address', 'lat', 'lng', 'verified', 'facilities', 'photo_url']);

            return response()->json([
                'data' => $rows->map(fn ($row) => [
                    'id' => $row->id,
                    'name' => $row->name,
                    'type' => $row->type,
                    'area' => $row->area,
                    'address' => $row->address,
                    'lat' => $row->lat,
                    'lng' => $row->lng,
                    'verified' => (bool) $row->verified,
                    'facilities' => $row->verified ? json_decode($row->facilities ?? '[]', true) : [],
                    'photo_url' => $row->verified ? $row->photo_url : null,
                ])->values(),
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Gagal mengambil data halte',
            ], 500);
        }
    }

    public function tarif(): JsonResponse
    {
        try {
            $rows = DB::table('tarif')->get(['category', 'nominal']);

            return response()->json([
                'data' => $rows,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Gagal mengambil data tarif',
            ], 500);
        }
    }

    public function cariRute(Request $request): JsonResponse
    {
        try {
            $asal = $request->query('asal');
            $tujuan = $request->query('tujuan');

            if (!is_string($asal) || !is_string($tujuan) || $asal === '' || $tujuan === '' || $asal === $tujuan) {
                return response()->json([
                    'message' => 'Halte asal dan tujuan tidak valid',
                ], 400);
            }

            $rows = DB::select("
                SELECT
                    r.id,
                    r.name AS route_name,
                    r.direction,
                    h.id AS stop_id,
                    h.name AS stop_name,
                    h.active AS stop_active,
                    rh.urutan
                FROM rute r
                JOIN rute_halte a ON a.route_id = r.id
                JOIN rute_halte b ON b.route_id = r.id
                JOIN rute_halte rh ON rh.route_id = r.id
                JOIN halte h ON h.id = rh.stop_id
                WHERE r.active = TRUE
                  AND r.status = 'Aktif'
                  AND a.stop_id = ?
                  AND b.stop_id = ?
                  AND a.urutan < b.urutan
                  AND rh.urutan BETWEEN a.urutan AND b.urutan
                ORDER BY r.id, rh.urutan
            ", [$asal, $tujuan]);

            $routes = [];
            foreach ($rows as $row) {
                if (!isset($routes[$row->id])) {
                    $routes[$row->id] = [
                        'id' => $row->id,
                        'name' => $row->route_name,
                        'direction' => $row->direction,
                        'available' => true,
                        'stops' => [],
                    ];
                }

                if (!$row->stop_active) {
                    $routes[$row->id]['available'] = false;
                }

                $routes[$row->id]['stops'][] = [
                    'id' => $row->stop_id,
                    'name' => $row->stop_name,
                    'urutan' => (int) $row->urutan,
                ];
            }

            $data = array_values(array_map(function ($route) {
                unset($route['available']);
                return $route;
            }, array_filter($routes, fn ($r) => $r['available'])));

            return response()->json(['data' => $data]);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Gagal mencari rute',
            ], 500);
        }
    }
}
