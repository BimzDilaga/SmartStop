<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminFareController extends Controller
{
    private const CATEGORIES = ['umum', 'pelajar', 'mahasiswa'];

    public function index(): JsonResponse
    {
        $rows = DB::table('tarif')
            ->orderByRaw("CASE category WHEN 'umum' THEN 1 WHEN 'pelajar' THEN 2 WHEN 'mahasiswa' THEN 3 ELSE 4 END")
            ->get(['id', 'category', 'nominal', 'updated_at']);

        return response()->json(['data' => $rows]);
    }

    public function show(string $category): JsonResponse
    {
        if (!in_array($category, self::CATEGORIES, true)) {
            return response()->json(['message' => 'Kategori tarif tidak valid.'], 400);
        }

        $row = DB::table('tarif')
            ->where('category', $category)
            ->first(['id', 'category', 'nominal', 'updated_at']);

        if (!$row) {
            return response()->json(['message' => 'Tarif tidak ditemukan.'], 404);
        }

        return response()->json(['data' => $row]);
    }

    public function update(Request $request, string $category): JsonResponse
    {
        if (!in_array($category, self::CATEGORIES, true)) {
            return response()->json(['message' => 'Kategori tarif tidak valid.'], 400);
        }

        $nominal = $request->input('nominal');
        if (!is_int($nominal) || $nominal < 0 || $nominal > 1000000) {
            return response()->json(['message' => 'Nominal tarif tidak valid.'], 400);
        }

        $exists = DB::table('tarif')->where('category', $category)->exists();
        if (!$exists) {
            return response()->json(['message' => 'Tarif tidak ditemukan.'], 404);
        }

        DB::table('tarif')
            ->where('category', $category)
            ->update([
                'nominal' => $nominal,
                'updated_at' => now(),
            ]);

        $row = DB::table('tarif')
            ->where('category', $category)
            ->first(['id', 'category', 'nominal', 'updated_at']);

        return response()->json([
            'message' => 'Tarif berhasil diperbarui.',
            'data' => $row,
        ]);
    }
}
