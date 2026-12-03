<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MobileServiceController extends Controller
{
    public function koridor(): JsonResponse
    {
        $rows = DB::table('rute as r')
            ->join('rute_halte as rh', 'rh.route_id', '=', 'r.id')
            ->join('halte as h', function ($join) {
                $join->on('h.id', '=', 'rh.stop_id')->where('h.active', true);
            })
            ->where('r.active', true)
            ->where('r.status', 'Aktif')
            ->orderBy('r.direction')
            ->orderBy('r.id')
            ->orderBy('rh.urutan')
            ->get(['r.id', 'r.name', 'r.direction', 'h.id as stop_id', 'h.name as stop_name', 'rh.urutan']);

        $routes = [];
        foreach ($rows as $row) {
            if (!isset($routes[$row->id])) {
                $routes[$row->id] = [
                    'id' => $row->id,
                    'name' => $row->name,
                    'direction' => $row->direction,
                    'stops' => [],
                ];
            }
            $routes[$row->id]['stops'][] = [
                'id' => $row->stop_id,
                'name' => $row->stop_name,
                'urutan' => (int) $row->urutan,
            ];
        }

        return response()->json(['data' => array_values($routes)]);
    }

    public function jadwal(): JsonResponse
    {
        $rows = DB::table('jadwal as j')
            ->join('rute as r', function ($join) {
                $join->on('r.id', '=', 'j.route_id')
                    ->where('r.active', true)
                    ->where('r.status', 'Aktif');
            })
            ->join('kendaraan as k', function ($join) {
                $join->on('k.id', '=', 'j.vehicle_id')->where('k.active', true);
            })
            ->join('jadwal_hari as h', 'h.schedule_id', '=', 'j.id')
            ->where('j.active', true)
            ->where('j.status', 'Aktif')
            ->orderBy('j.departure_time')
            ->orderBy('j.id')
            ->orderBy('h.day')
            ->get([
                'j.id',
                'j.route_id',
                'j.vehicle_id',
                'r.name as route_name',
                'r.direction',
                'k.name as vehicle_name',
                'h.day',
                'j.departure_time',
                'j.arrival_time',
            ])
            ->map(function ($row) {
                $row->departure_time = substr((string) $row->departure_time, 0, 5);
                $row->arrival_time = substr((string) $row->arrival_time, 0, 5);
                return $row;
            });

        return response()->json(['data' => $rows]);
    }

    public function listFeedback(Request $request): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');

        $rows = DB::table('masukan')
            ->where('user_id', $user->id)
            ->where('active', true)
            ->orderByDesc('id')
            ->limit(50)
            ->get(['id', 'category', 'subject', 'message', 'status', 'response', 'created_at']);

        return response()
            ->json(['data' => $rows])
            ->header('Cache-Control', 'private, no-store');
    }

    public function submitFeedback(Request $request): JsonResponse
    {
        $category = $request->input('category');
        $subject = is_string($request->input('subject')) ? trim($request->input('subject')) : '';
        $message = is_string($request->input('message')) ? trim($request->input('message')) : '';

        if (
            !in_array($category, ['Kritik', 'Saran', 'Keluhan', 'Lainnya'], true)
            || $subject === ''
            || mb_strlen($subject) > 150
            || $message === ''
            || mb_strlen($message) > 5000
        ) {
            return response()->json([
                'message' => 'Isi kategori, judul (maksimal 150 karakter), dan pesan (maksimal 5000 karakter).',
            ], 400);
        }

        $user = $request->attributes->get('smartstop_user');

        DB::table('masukan')->insert([
            'user_id' => $user->id,
            'category' => $category,
            'subject' => $subject,
            'message' => $message,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()
            ->json(['message' => 'Laporan terkirim.'], 201)
            ->header('Cache-Control', 'private, no-store');
    }
}
