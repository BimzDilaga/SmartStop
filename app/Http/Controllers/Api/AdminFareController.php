<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminFareController extends Controller
{
    private const DEFAULT_CATEGORIES = [
        'umum',
        'pelajar',
        'mahasiswa'
    ];

    private function formatFare(object $row): array
    {
        return [
            'id' => $row->id,
            'category' => $row->category,
            'label' => $row->label ?? ucfirst($row->category),
            'nominal' => (int) $row->nominal,
            'updated_at' => $row->updated_at
        ];
    }

    private function findFare(string $id): object
    {
        $row = DB::table('tarif')
            ->where('id', $id)
            ->first();

        abort_unless($row, 404, 'Tarif tidak ditemukan.');

        return $row;
    }

    private function validateFare(Request $request): array
    {
        if (is_string($request->input('label'))) {
            $request->merge([
                'label' => trim($request->input('label'))
            ]);
        }

        return $request->validate([
            'label' => 'required|string|max:100',
            'nominal' => 'required|integer|min:0|max:1000000'
        ]);
    }

    private function duplicateLabel(
        string $label,
        ?string $ignoreId = null
    ): bool {
        $query = DB::table('tarif')
            ->whereRaw(
                'LOWER(COALESCE(label, category)) = ?',
                [mb_strtolower($label)]
            );

        if ($ignoreId !== null) {
            $query->where('id', '!=', $ignoreId);
        }

        return $query->exists();
    }

    private function handleDuplicate(
        QueryException $error
    ): JsonResponse {
        if (
            (int) ($error->errorInfo[1] ?? 0) === 1062 ||
            str_contains(
                strtolower($error->getMessage()),
                'unique constraint failed'
            )
        ) {
            return response()->json([
                'message' => 'Kategori tarif sudah tersedia.'
            ], 409);
        }

        throw $error;
    }

    // READ
    public function index(): JsonResponse
    {
        $rows = DB::table('tarif')
            ->orderBy('id')
            ->get()
            ->map(fn ($row) => $this->formatFare($row));

        return response()->json([
            'data' => $rows
        ]);
    }

    // DETAIL
    public function show(string $id): JsonResponse
    {
        return response()->json([
            'data' => $this->formatFare(
                $this->findFare($id)
            )
        ]);
    }

    // CREATE
    public function store(Request $request): JsonResponse
    {
        $data = $this->validateFare($request);

        if ($this->duplicateLabel($data['label'])) {
            return response()->json([
                'message' => 'Nama kategori sudah tersedia.'
            ], 409);
        }

        $name = mb_strtolower($data['label']);

        $category = in_array(
            $name,
            self::DEFAULT_CATEGORIES,
            true
        )
            ? $name
            : 'custom-' . Str::uuid();

        try {
            $id = DB::table('tarif')->insertGetId([
                'category' => $category,
                'label' => $data['label'],
                'nominal' => (int) $data['nominal'],
                'updated_at' => now()
            ]);
        } catch (QueryException $error) {
            return $this->handleDuplicate($error);
        }

        return response()->json([
            'message' => 'Tarif berhasil ditambahkan.',
            'data' => $this->formatFare(
                $this->findFare((string) $id)
            )
        ], 201);
    }

    // UPDATE
    public function update(
        Request $request,
        string $id
    ): JsonResponse {
        $data = $this->validateFare($request);

        try {
            return DB::transaction(function () use ($id, $data) {
                $row = DB::table('tarif')
                    ->where('id', $id)
                    ->lockForUpdate()
                    ->first();

                abort_unless(
                    $row,
                    404,
                    'Tarif tidak ditemukan.'
                );

                $name = mb_strtolower($data['label']);

                if (
                    in_array(
                        $name,
                        self::DEFAULT_CATEGORIES,
                        true
                    ) &&
                    $name !== $row->category
                ) {
                    return response()->json([
                        'message' => 'Nama ini khusus kategori akun bawaan.'
                    ], 409);
                }

                if ($this->duplicateLabel(
                    $data['label'],
                    $id
                )) {
                    return response()->json([
                        'message' => 'Nama kategori sudah digunakan.'
                    ], 409);
                }

                DB::table('tarif')
                    ->where('id', $id)
                    ->update([
                        'label' => $data['label'],
                        'nominal' => (int) $data['nominal'],
                        'updated_at' => now()
                    ]);

                return response()->json([
                    'message' => 'Tarif berhasil diperbarui.',
                    'data' => $this->formatFare(
                        $this->findFare($id)
                    )
                ]);
            });
        } catch (QueryException $error) {
            return $this->handleDuplicate($error);
        }
    }

    // DELETE
    public function destroy(string $id): JsonResponse
    {
        $deleted = DB::table('tarif')
            ->where('id', $id)
            ->delete();

        if (!$deleted) {
            return response()->json([
                'message' => 'Tarif tidak ditemukan.'
            ], 404);
        }

        return response()->json([
            'message' => 'Tarif berhasil dihapus.'
        ]);
    }
}