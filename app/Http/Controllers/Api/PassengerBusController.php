<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class PassengerBusController extends Controller
{
    public function index(): JsonResponse
    {
        try {
            $rows = DB::select("
                SELECT
                    k.id,
                    k.name,
                    k.status,
                    k.capacity,
                    p.id AS trip_id,
                    p.route_id,
                    p.reported_at,
                    CASE WHEN p.id IS NULL THEN NULL ELSE (SELECT COUNT(*) FROM tiket t JOIN pesanan o ON o.id = t.order_id WHERE o.trip_id = p.id AND t.status = 'boarded') END AS passengers,
                    NULL AS eta,
                    p.status AS trip_status,
                    r.name AS route_name,
                    r.direction,
                    p.last_stop_id,
                    h.name AS last_stop_name,
                    (
                        SELECT h2.name
                        FROM rute_halte rh2
                        JOIN halte h2 ON h2.id = rh2.stop_id
                        WHERE rh2.route_id = p.route_id
                          AND rh2.urutan > rh.urutan
                        ORDER BY rh2.urutan ASC
                        LIMIT 1
                    ) AS next_stop_name
                FROM kendaraan k
                LEFT JOIN perjalanan p ON p.id = (
                    SELECT p2.id FROM perjalanan p2
                    WHERE p2.vehicle_id = k.id AND p2.status = 'Berjalan'
                    ORDER BY p2.started_at DESC, p2.id DESC
                    LIMIT 1
                )
                LEFT JOIN rute r ON r.id = p.route_id
                LEFT JOIN halte h ON h.id = p.last_stop_id
                LEFT JOIN rute_halte rh ON rh.route_id = p.route_id AND rh.stop_id = p.last_stop_id
                WHERE k.active = TRUE
                ORDER BY k.id
            ");

            return response()
                ->json(['data' => $rows])
                ->header('Cache-Control', 'private, no-store');
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Gagal mengambil posisi bus'], 500);
        }
    }
}
