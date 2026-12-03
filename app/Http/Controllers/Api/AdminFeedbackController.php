<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminFeedbackController extends Controller
{
    private function findFeedback(string $id): ?object
    {
        return DB::table('masukan as m')
            ->join('users as u', 'u.id', '=', 'm.user_id')
            ->leftJoin('users as a', 'a.id', '=', 'm.responded_by')
            ->where('m.id', $id)
            ->where('m.active', true)
            ->first([
                'm.id',
                'm.user_id',
                'u.name as sender_name',
                'u.email as sender_email',
                'm.category',
                'm.subject',
                'm.message',
                'm.status',
                'm.response',
                'm.responded_by',
                'a.name as admin_name',
                'm.responded_at',
                'm.created_at',
                'm.updated_at',
            ]);
    }

    public function index(): JsonResponse
    {
        $rows = DB::table('masukan as m')
            ->join('users as u', 'u.id', '=', 'm.user_id')
            ->leftJoin('users as a', 'a.id', '=', 'm.responded_by')
            ->where('m.active', true)
            ->orderByRaw("CASE m.status WHEN 'Baru' THEN 1 WHEN 'Diproses' THEN 2 WHEN 'Ditanggapi' THEN 3 ELSE 4 END")
            ->orderByDesc('m.created_at')
            ->get([
                'm.id',
                'm.user_id',
                'u.name as sender_name',
                'u.email as sender_email',
                'm.category',
                'm.subject',
                'm.message',
                'm.status',
                'm.response',
                'm.responded_by',
                'a.name as admin_name',
                'm.responded_at',
                'm.created_at',
                'm.updated_at',
            ]);

        return response()->json(['data' => $rows]);
    }

    public function show(string $id): JsonResponse
    {
        $feedback = $this->findFeedback($id);
        if (!$feedback) {
            return response()->json(['message' => 'Masukan tidak ditemukan.'], 404);
        }

        return response()->json(['data' => $feedback]);
    }

    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $status = $request->input('status');
        if (!in_array($status, ['Baru', 'Diproses'], true)) {
            return response()->json(['message' => 'Status masukan tidak valid.'], 400);
        }

        $feedback = $this->findFeedback($id);
        if (!$feedback) {
            return response()->json(['message' => 'Masukan tidak ditemukan.'], 404);
        }

        if ($feedback->status === 'Ditanggapi') {
            return response()->json(['message' => 'Masukan sudah ditanggapi.'], 409);
        }

        DB::table('masukan')
            ->where('id', $id)
            ->where('active', true)
            ->where('status', '!=', 'Ditanggapi')
            ->update([
                'status' => $status,
                'updated_at' => now(),
            ]);

        return response()->json([
            'message' => 'Status masukan berhasil diperbarui.',
            'data' => $this->findFeedback($id),
        ]);
    }

    public function respond(Request $request, string $id): JsonResponse
    {
        $raw = $request->input('response');
        $responseText = is_string($raw) ? trim($raw) : '';

        if ($responseText === '' || mb_strlen($responseText) > 5000) {
            return response()->json([
                'message' => 'Tanggapan wajib diisi, maksimal 5000 karakter.',
            ], 400);
        }

        $feedback = $this->findFeedback($id);
        if (!$feedback) {
            return response()->json(['message' => 'Masukan tidak ditemukan.'], 404);
        }

        if ($feedback->status === 'Ditanggapi') {
            return response()->json(['message' => 'Masukan sudah ditanggapi sebelumnya.'], 409);
        }

        $actor = $request->attributes->get('smartstop_user');

        DB::table('masukan')
            ->where('id', $id)
            ->where('active', true)
            ->where('status', '!=', 'Ditanggapi')
            ->update([
                'response' => $responseText,
                'responded_by' => $actor->id,
                'responded_at' => now(),
                'status' => 'Ditanggapi',
                'updated_at' => now(),
            ]);

        return response()->json([
            'message' => 'Tanggapan berhasil disimpan.',
            'data' => $this->findFeedback($id),
        ]);
    }
}
