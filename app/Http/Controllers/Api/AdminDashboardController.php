<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class AdminDashboardController extends Controller
{
    public function index(): JsonResponse
    {
        $statistics = [
            'total_passengers' => DB::table('users')->where('role', 'penumpang')->where('status', 'aktif')->count(),
            'active_drivers' => DB::table('users')->where('role', 'sopir')->where('status', 'aktif')->count(),
            'pending_passengers' => DB::table('users')->where('role', 'penumpang')->where('status', 'menunggu_verifikasi')->count(),
            'total_stops' => DB::table('halte')->where('active', true)->count(),
            'verified_stops' => DB::table('halte')->where('active', true)->where('verified', true)->count(),
            'total_routes' => DB::table('rute')->where('active', true)->count(),
            'active_routes' => DB::table('rute')->where('active', true)->where('status', 'Aktif')->count(),
            'total_vehicles' => DB::table('kendaraan')->where('active', true)->count(),
            'available_vehicles' => DB::table('kendaraan')->where('active', true)->where('status', 'Tersedia')->count(),
            'operating_vehicles' => DB::table('kendaraan')->where('active', true)->where('status', 'Beroperasi')->count(),
            'maintenance_vehicles' => DB::table('kendaraan')->where('active', true)->where('status', 'Perawatan')->count(),
            'total_schedules' => DB::table('jadwal')->where('active', true)->count(),
            'active_schedules' => DB::table('jadwal')->where('active', true)->where('status', 'Aktif')->count(),
            'draft_schedules' => DB::table('jadwal')->where('active', true)->where('status', 'Draf')->count(),
            'published_information' => DB::table('informasi')->where('active', true)->where('status', 'Dipublikasikan')->count(),
            'draft_information' => DB::table('informasi')->where('active', true)->where('status', 'Draf')->count(),
            'total_feedback' => DB::table('masukan')->where('active', true)->count(),
            'new_feedback' => DB::table('masukan')->where('active', true)->where('status', 'Baru')->count(),
            'processing_feedback' => DB::table('masukan')->where('active', true)->where('status', 'Diproses')->count(),
            'answered_feedback' => DB::table('masukan')->where('active', true)->where('status', 'Ditanggapi')->count(),
        ];

        $recentFeedback = DB::table('masukan as m')
            ->join('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.active', true)
            ->orderByDesc('m.created_at')
            ->orderByDesc('m.id')
            ->limit(5)
            ->get(['m.id', 'u.name as sender_name', 'm.subject', 'm.category', 'm.message', 'm.status', 'm.created_at']);

        $recentSchedules = DB::table('jadwal as j')
            ->join('rute as r', 'r.id', '=', 'j.route_id')
            ->join('kendaraan as k', 'k.id', '=', 'j.vehicle_id')
            ->join('users as u', 'u.id', '=', 'j.driver_id')
            ->where('j.active', true)
            ->orderByDesc('j.updated_at')
            ->orderBy('j.id')
            ->limit(5)
            ->get([
                'j.id',
                'r.name as route_name',
                'k.name as vehicle_name',
                'u.name as driver_name',
                'j.departure_time',
                'j.arrival_time',
                'j.status',
            ]);

        $fares = DB::table('tarif')
            ->orderByRaw("CASE category WHEN 'umum' THEN 1 WHEN 'pelajar' THEN 2 WHEN 'mahasiswa' THEN 3 ELSE 4 END")
            ->get(['category', 'nominal']);

        return response()->json([
            'data' => [
                'statistics' => $statistics,
                'recent_feedback' => $recentFeedback,
                'recent_schedules' => $recentSchedules,
                'fares' => $fares,
            ],
        ]);
    }
}
