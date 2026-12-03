<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminInformationController extends Controller
{
    private const CATEGORIES = ['Pengumuman', 'Perubahan Jadwal', 'Perubahan Rute', 'Gangguan Layanan'];

    private function validateInfo(array $body): array
    {
        $title = trim((string) ($body['title'] ?? ''));
        $content = trim((string) ($body['content'] ?? ''));
        $category = $body['category'] ?? 'Pengumuman';
        $status = $body['status'] ?? 'Draf';

        if ($title === '' || mb_strlen($title) > 150) {
            abort(400, 'Judul informasi wajib diisi, maksimal 150 karakter.');
        }
        if ($content === '' || mb_strlen($content) > 10000) {
            abort(400, 'Isi informasi wajib diisi, maksimal 10000 karakter.');
        }
        if (!in_array($category, self::CATEGORIES, true)) {
            abort(400, 'Kategori informasi tidak valid.');
        }
        if (!in_array($status, ['Draf', 'Dipublikasikan'], true)) {
            abort(400, 'Status informasi tidak valid.');
        }

        return [
            'title' => $title,
            'content' => $content,
            'category' => $category,
            'status' => $status,
        ];
    }

    private function findInformation(string $id): ?object
    {
        return DB::table('informasi as i')
            ->join('users as u', 'u.id', '=', 'i.created_by')
            ->where('i.id', $id)
            ->where('i.active', true)
            ->first([
                'i.id',
                'i.title',
                'i.category',
                'i.content',
                'i.status',
                'i.created_by',
                'u.name as author',
                'i.published_at',
                'i.created_at',
                'i.updated_at',
            ]);
    }

    public function index(): JsonResponse
    {
        $rows = DB::table('informasi as i')
            ->join('users as u', 'u.id', '=', 'i.created_by')
            ->where('i.active', true)
            ->orderByDesc('i.created_at')
            ->get([
                'i.id',
                'i.title',
                'i.category',
                'i.content',
                'i.status',
                'i.created_by',
                'u.name as author',
                'i.published_at',
                'i.created_at',
                'i.updated_at',
            ]);

        return response()->json(['data' => $rows]);
    }

    public function show(string $id): JsonResponse
    {
        $info = $this->findInformation($id);
        if (!$info) {
            return response()->json(['message' => 'Informasi tidak ditemukan.'], 404);
        }

        return response()->json(['data' => $info]);
    }

    public function store(Request $request): JsonResponse
    {
        $id = strtoupper(trim((string) $request->input('id', '')));
        if (!preg_match('/^[A-Z0-9][A-Z0-9-]{0,23}$/', $id)) {
            return response()->json(['message' => 'Kode informasi tidak valid.'], 400);
        }

        $info = $this->validateInfo($request->all());
        $actor = $request->attributes->get('smartstop_user');

        try {
            DB::table('informasi')->insert([
                'id' => $id,
                'title' => $info['title'],
                'category' => $info['category'],
                'content' => $info['content'],
                'status' => $info['status'],
                'created_by' => $actor->id,
                'published_at' => $info['status'] === 'Dipublikasikan' ? now() : null,
                'active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                return response()->json(['message' => 'Kode informasi sudah digunakan.'], 409);
            }
            throw $e;
        }

        return response()->json([
            'message' => 'Informasi berhasil ditambahkan.',
            'data' => $this->findInformation($id),
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $info = $this->validateInfo($request->all());
        $existing = DB::table('informasi')->where('id', $id)->where('active', true)->first(['id', 'published_at']);

        if (!$existing) {
            return response()->json(['message' => 'Informasi tidak ditemukan.'], 404);
        }

        $publishedAt = $info['status'] === 'Draf'
            ? null
            : ($existing->published_at ?? now());

        DB::table('informasi')
            ->where('id', $id)
            ->where('active', true)
            ->update([
                'title' => $info['title'],
                'category' => $info['category'],
                'content' => $info['content'],
                'published_at' => $publishedAt,
                'status' => $info['status'],
                'updated_at' => now(),
            ]);

        return response()->json([
            'message' => 'Informasi berhasil diperbarui.',
            'data' => $this->findInformation($id),
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        $affected = DB::table('informasi')
            ->where('id', $id)
            ->where('active', true)
            ->update(['active' => false, 'updated_at' => now()]);

        if ($affected === 0) {
            return response()->json(['message' => 'Informasi tidak ditemukan.'], 404);
        }

        return response()->json(['message' => 'Informasi berhasil dinonaktifkan.']);
    }
}
