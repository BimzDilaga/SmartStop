<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class PassengerVerificationController extends Controller
{
    public static function validateUploadedDocument(?UploadedFile $file): array
    {
        if (!$file || !$file->isValid()) {
            return ['error' => 'Dokumen identitas wajib diunggah.', 'status' => 400];
        }

        if ($file->getSize() > 5 * 1024 * 1024) {
            return ['error' => 'Ukuran dokumen maksimal 5 MB.', 'status' => 413];
        }

        $mime = (string) $file->getClientMimeType();
        if (!in_array($mime, ['image/jpeg', 'image/png', 'application/pdf'], true)) {
            return ['error' => 'Dokumen harus berformat JPG, PNG, atau PDF.', 'status' => 415];
        }

        $contents = file_get_contents($file->getRealPath());
        if ($contents === false || !self::hasValidSignature($mime, $contents)) {
            return ['error' => 'Isi file tidak sesuai format dokumen.', 'status' => 415];
        }

        return ['error' => null, 'status' => 200, 'mime' => $mime, 'contents' => $contents];
    }

    private static function hasValidSignature(string $mime, string $contents): bool
    {
        if ($mime === 'image/jpeg') {
            return strlen($contents) >= 3
                && ord($contents[0]) === 0xff
                && ord($contents[1]) === 0xd8
                && ord($contents[2]) === 0xff;
        }

        if ($mime === 'image/png') {
            return strlen($contents) >= 8
                && substr($contents, 0, 8) === "\x89PNG\r\n\x1a\n";
        }

        if ($mime === 'application/pdf') {
            return str_starts_with($contents, '%PDF-');
        }

        return false;
    }

    private function selectColumns(): array
    {
        return [
            'id',
            'user_id',
            'category',
            'institution',
            'student_number',
            'document_name',
            'document_mime',
            'document_size',
            'status',
            'admin_note',
            'reviewed_at',
            'revoked_at',
            'revoke_reason',
            'created_at',
            'updated_at',
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');

        $rows = DB::table('verifikasi_pendidikan')
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->get($this->selectColumns());

        return response()
            ->json(['data' => $rows])
            ->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $category = $request->input('category');
        $institution = trim((string) $request->input('institution', ''));
        $studentNumber = trim((string) $request->input('student_number', ''));

        if (!in_array($category, ['pelajar', 'mahasiswa'], true)) {
            return response()->json(['message' => 'Kategori pendidikan tidak valid.'], 400);
        }

        if ($institution === '' || mb_strlen($institution) > 150) {
            return response()->json(['message' => 'Nama sekolah atau universitas tidak valid.'], 400);
        }

        if ($studentNumber === '' || mb_strlen($studentNumber) > 50) {
            return response()->json(['message' => 'NIS atau NIM tidak valid.'], 400);
        }

        $file = $request->file('document');
        $validated = self::validateUploadedDocument($file);
        if ($validated['error'] !== null) {
            return response()->json(['message' => $validated['error']], $validated['status']);
        }
        $mime = $validated['mime'];
        $contents = $validated['contents'];

        $actor = $request->attributes->get('smartstop_user');

        $stored = DB::transaction(function () use ($actor, $category, $institution, $studentNumber, $file, $mime, $contents) {
            $user = DB::table('users')
                ->where('id', $actor->id)
                ->lockForUpdate()
                ->first(['id', 'category', 'role', 'status']);

            if (!$user || $user->role !== 'penumpang' || $user->status !== 'aktif') {
                abort(403, 'Akun penumpang tidak aktif.');
            }

            if ($user->category !== 'umum') {
                abort(409, 'Akun sudah memiliki kategori pendidikan.');
            }

            $existing = DB::table('verifikasi_pendidikan')
                ->where('user_id', $user->id)
                ->whereIn('status', ['Menunggu', 'Disetujui'])
                ->lockForUpdate()
                ->exists();

            if ($existing) {
                abort(409, 'Masih terdapat pengajuan atau verifikasi aktif.');
            }

            $insertedId = DB::table('verifikasi_pendidikan')->insertGetId([
                'user_id' => $user->id,
                'category' => $category,
                'institution' => $institution,
                'student_number' => $studentNumber,
                'document_name' => mb_substr($file->getClientOriginalName(), 0, 255),
                'document_mime' => $mime,
                'document_size' => (int) $file->getSize(),
                'document_data' => 'ENC1:'.\Illuminate\Support\Facades\Crypt::encryptString($contents),
                'status' => 'Menunggu',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return DB::table('verifikasi_pendidikan')
                ->where('id', $insertedId)
                ->first($this->selectColumns());
        });

        return response()
            ->json([
                'message' => 'Pengajuan berhasil dikirim. Silakan tunggu pemeriksaan admin.',
                'data' => $stored,
            ], 201)
            ->header('Cache-Control', 'private, no-store');
    }
}
