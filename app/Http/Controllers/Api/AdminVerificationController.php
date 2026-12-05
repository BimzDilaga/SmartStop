<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class AdminVerificationController extends Controller
{
    private function baseQuery()
    {
        return DB::table('verifikasi_pendidikan as v')
            ->join('users as u', 'u.id', '=', 'v.user_id')
            ->leftJoin('users as a', 'a.id', '=', 'v.reviewed_by')
            ->select(
                'v.id',
                'v.user_id',
                'u.name as user_name',
                'u.email as user_email',
                'u.category as current_category',
                'v.category',
                'v.institution',
                'v.student_number',
                'v.document_name',
                'v.document_mime',
                'v.document_size',
                'v.status',
                'v.admin_note',
                'v.reviewed_by',
                'a.name as reviewer_name',
                'v.reviewed_at',
                'v.revoked_by',
                'v.revoked_at',
                'v.revoke_reason',
                'v.created_at',
                'v.updated_at'
            );
    }

    private function findVerification(string $id): ?object
    {
        return $this->baseQuery()->where('v.id', $id)->first();
    }

    private function lockVerification(string $id): array
    {
        $ref = DB::table('verifikasi_pendidikan')->where('id', $id)->first(['user_id']);
        if (!$ref) {
            abort(404, 'Pengajuan verifikasi tidak ditemukan.');
        }

        $user = DB::table('users')
            ->where('id', $ref->user_id)
            ->lockForUpdate()
            ->first(['id', 'role', 'status', 'category']);

        if (!$user || $user->role !== 'penumpang') {
            abort(409, 'Akun penumpang tidak valid.');
        }

        $verification = DB::table('verifikasi_pendidikan')
            ->where('id', $id)
            ->lockForUpdate()
            ->first(['id', 'user_id', 'category', 'status']);

        if (!$verification) {
            abort(404, 'Pengajuan verifikasi tidak ditemukan.');
        }

        return ['user' => $user, 'verification' => $verification];
    }

    public function index(): JsonResponse
    {
        $rows = $this->baseQuery()
            ->orderByRaw("CASE v.status WHEN 'Menunggu' THEN 1 WHEN 'Disetujui' THEN 2 WHEN 'Ditolak' THEN 3 WHEN 'Dicabut' THEN 4 ELSE 5 END")
            ->orderByDesc('v.created_at')
            ->orderByDesc('v.id')
            ->get();

        return response()
            ->json(['data' => $rows])
            ->header('Cache-Control', 'no-store');
    }

    public function show(string $id): JsonResponse
    {
        $verification = $this->findVerification($id);
        if (!$verification) {
            return response()->json(['message' => 'Pengajuan verifikasi tidak ditemukan.'], 404);
        }

        return response()
            ->json(['data' => $verification])
            ->header('Cache-Control', 'no-store');
    }

    public function document(string $id): Response|JsonResponse
    {
        return $this->documentResponse($id, false);
    }

    public function preview(string $id): Response|JsonResponse
    {
        return $this->documentResponse($id, true);
    }

    private function documentResponse(string $id, bool $inline): Response|JsonResponse
    {
        $document = DB::table('verifikasi_pendidikan')
            ->where('id', $id)
            ->first(['document_name', 'document_mime', 'document_data']);

        if (!$document) {
            return response()->json(['message' => 'Dokumen tidak ditemukan.'], 404);
        }

        $extensions = [
            'image/jpeg' => '.jpg',
            'image/png' => '.png',
            'application/pdf' => '.pdf',
        ];

        if (!isset($extensions[$document->document_mime])) {
            return response()->json(['message' => 'Jenis dokumen tidak didukung.'], 415);
        }

        $safeName = 'verifikasi-'.((int) $id).$extensions[$document->document_mime];

        $contents = $document->document_data;
        if (str_starts_with($contents, 'ENC1:')) {
            $contents = \Illuminate\Support\Facades\Crypt::decryptString(substr($contents, 5));
        }
        return response($contents, 200, [
            'Content-Type' => $document->document_mime,
            'Content-Disposition' => ($inline ? 'inline' : 'attachment')."; filename=\"{$safeName}\"",
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; frame-ancestors 'self'; sandbox",
        ]);
    }

    public function review(Request $request, string $id): JsonResponse
    {
        $status = $request->input('status');
        $rawNote = $request->input('admin_note');
        $note = is_string($rawNote) ? trim($rawNote) : '';

        if (!in_array($status, ['Disetujui', 'Ditolak'], true)) {
            return response()->json(['message' => 'Status pemeriksaan tidak valid.'], 400);
        }

        if ($status === 'Ditolak' && $note === '') {
            return response()->json(['message' => 'Alasan penolakan wajib diisi.'], 400);
        }

        if (mb_strlen($note) > 1000) {
            return response()->json(['message' => 'Catatan maksimal 1000 karakter.'], 400);
        }

        $actor = $request->attributes->get('smartstop_user');

        $stored = DB::transaction(function () use ($id, $status, $note, $actor) {
            ['user' => $user, 'verification' => $verification] = $this->lockVerification($id);

            if ($verification->status !== 'Menunggu') {
                abort(409, 'Pengajuan sudah diperiksa sebelumnya.');
            }

            if ($status === 'Disetujui') {
                if ($user->status !== 'aktif') {
                    abort(409, 'Akun penumpang belum aktif.');
                }

                if ($user->category !== 'umum') {
                    abort(409, 'Penumpang sudah memiliki kategori pendidikan.');
                }

                $alreadyApproved = DB::table('verifikasi_pendidikan')
                    ->where('user_id', $user->id)
                    ->where('status', 'Disetujui')
                    ->lockForUpdate()
                    ->exists();

                if ($alreadyApproved) {
                    abort(409, 'Penumpang sudah memiliki verifikasi aktif.');
                }

                DB::table('users')->where('id', $user->id)->update([
                    'category' => $verification->category,
                    'updated_at' => now(),
                ]);
            }

            DB::table('verifikasi_pendidikan')->where('id', $id)->update([
                'status' => $status,
                'admin_note' => $note !== '' ? $note : null,
                'reviewed_by' => $actor->id,
                'reviewed_at' => now(),
                'updated_at' => now(),
            ]);

            return $this->findVerification($id);
        });

        return response()->json([
            'message' => $status === 'Disetujui'
                ? 'Verifikasi berhasil disetujui.'
                : 'Pengajuan verifikasi ditolak.',
            'data' => $stored,
        ]);
    }

    public function revoke(Request $request, string $id): JsonResponse
    {
        $rawReason = $request->input('revoke_reason');
        $reason = is_string($rawReason) ? trim($rawReason) : '';

        if ($reason === '' || mb_strlen($reason) > 1000) {
            return response()->json(['message' => 'Alasan pencabutan wajib diisi, maksimal 1000 karakter.'], 400);
        }

        $actor = $request->attributes->get('smartstop_user');

        $stored = DB::transaction(function () use ($id, $reason, $actor) {
            ['user' => $user, 'verification' => $verification] = $this->lockVerification($id);

            if ($verification->status !== 'Disetujui') {
                abort(409, 'Hanya verifikasi aktif yang dapat dicabut.');
            }

            DB::table('verifikasi_pendidikan')->where('id', $id)->update([
                'status' => 'Dicabut',
                'revoked_by' => $actor->id,
                'revoked_at' => now(),
                'revoke_reason' => $reason,
                'updated_at' => now(),
            ]);

            DB::table('users')->where('id', $user->id)->update([
                'category' => 'umum',
                'updated_at' => now(),
            ]);

            return $this->findVerification($id);
        });

        return response()->json([
            'message' => 'Verifikasi berhasil dicabut.',
            'data' => $stored,
        ]);
    }
}
