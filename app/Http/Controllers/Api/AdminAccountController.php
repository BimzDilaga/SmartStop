<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AdminAccountController extends Controller
{
    public function index(): JsonResponse
    {
        $rows = DB::table('users')
            ->whereIn('role', ['penumpang', 'sopir'])
            ->orderByDesc('created_at')
            ->get(['id', 'name', 'email', 'phone', 'role', 'category', 'registration_category', 'email_verified_at', 'status', 'created_at']);

        return response()->json(['data' => $rows]);
    }

    public function store(Request $request): JsonResponse
    {
        $name = $request->input('name');
        $email = $request->input('email');
        $phone = $request->input('phone');
        $password = $request->input('password');
        $role = $request->input('role');

        if ($role && $role !== 'sopir') {
            return response()->json([
                'message' => 'Hanya akun sopir yang dapat dibuat',
            ], 400);
        }

        if (
            !is_string($name)
            || trim($name) === ''
            || mb_strlen(trim($name)) > 100
            || !is_string($email)
            || strlen($email) > 254
            || !filter_var(trim($email), FILTER_VALIDATE_EMAIL)
            || !is_string($password)
            || mb_strlen($password) < 8
            || strlen($password) > 72
            || ($phone !== null && $phone !== '' && (!is_string($phone) || !preg_match('/^[+0-9\s-]{8,20}$/', $phone)))
        ) {
            return response()->json([
                'message' => 'Data sopir tidak valid',
            ], 400);
        }

        $normalizedEmail = strtolower(trim($email));
        $rounds = (int) config('hashing.bcrypt.rounds', 12);
        $actor = $request->attributes->get('smartstop_user');

        try {
            $driver = User::create([
                'name' => trim($name),
                'email' => $normalizedEmail,
                'phone' => $phone ?: null,
                'password_hash' => Hash::make($password, ['rounds' => $rounds]),
                'role' => 'sopir',
                'category' => 'umum',
                'status' => 'aktif',
                'created_by' => $actor?->id,
            ]);
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                return response()->json([
                    'message' => 'Email sudah digunakan',
                ], 409);
            }

            throw $e;
        }

        return response()->json([
            'message' => 'Akun sopir berhasil dibuat',
            'data' => [
                'id' => $driver->id,
                'name' => $driver->name,
                'email' => $driver->email,
                'phone' => $driver->phone,
                'role' => 'sopir',
                'category' => 'umum',
                'status' => 'aktif',
            ],
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $name = $request->input('name');
        $phone = $request->input('phone');

        if (
            !is_string($name)
            || trim($name) === ''
            || mb_strlen(trim($name)) > 100
            || ($phone !== null && $phone !== '' && (!is_string($phone) || !preg_match('/^[+0-9\s-]{8,20}$/', $phone)))
        ) {
            return response()->json([
                'message' => 'Data akun tidak valid',
            ], 400);
        }

        $affected = DB::table('users')
            ->where('id', $id)
            ->whereIn('role', ['penumpang', 'sopir'])
            ->update([
                'name' => trim($name),
                'phone' => $phone ?: null,
                'updated_at' => now(),
            ]);

        if ($affected === 0 && !DB::table('users')->where('id', $id)->whereIn('role', ['penumpang', 'sopir'])->exists()) {
            return response()->json([
                'message' => 'Akun tidak ditemukan',
            ], 404);
        }

        $row = DB::table('users')
            ->where('id', $id)
            ->first(['id', 'name', 'email', 'phone', 'role', 'category', 'status', 'created_at']);

        return response()->json([
            'message' => 'Data akun berhasil diperbarui',
            'data' => $row,
        ]);
    }

    public function verifyEmail(Request $request, string $id): JsonResponse
    {
        if (is_string($request->input('reason'))) $request->merge(['reason' => trim($request->input('reason'))]);
        $data = $request->validate(['reason' => 'required|string|min:10|max:1000']);
        $actor = $request->attributes->get('smartstop_user');
        abort_unless($actor?->role === 'admin', 403);
        $changed = DB::transaction(function () use ($id) {
            $user = DB::table('users')->where('id', $id)->lockForUpdate()->first();
            abort_unless($user && $user->role === 'penumpang', 404, 'Akun penumpang tidak ditemukan.');
            abort_unless(in_array($user->status, ['menunggu_verifikasi', 'aktif'], true), 409, 'Akun dinonaktifkan tidak dapat diaktifkan lewat verifikasi email.');
            if ($user->email_verified_at) return false;
            DB::table('users')->where('id', $id)->update(['email_verified_at' => now(), 'status' => 'aktif', 'updated_at' => now()]);
            DB::table('email_otps')->where('user_id', $id)->where('purpose', 'register')->whereNull('used_at')->update(['used_at' => now()]);
            return true;
        });
        if ($changed) \Illuminate\Support\Facades\Log::notice('Admin verified passenger email', ['admin_id' => $actor->id, 'user_id' => $id, 'reason' => $data['reason']]);
        return response()->json(['message' => 'Email terverifikasi. Akun pelajar tetap memerlukan persetujuan kartu di menu Verifikasi Pendidikan.']);
    }

    public function destroy(string $id): JsonResponse
    {
        app(\App\Services\AdminDeletion::class)->delete('users', $id);
        return response()->json(['message' => 'Akun berhasil dihapus permanen.']);
    }
}
