<?php

namespace App\Services;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

class AdminDeletion
{
    private const DEPENDENCIES = [
        'halte' => [['rute_halte', 'stop_id', 'urutan rute'], ['perjalanan', 'last_stop_id', 'riwayat perjalanan'],
            ['pesanan', 'origin_id', 'asal pesanan'], ['pesanan', 'destination_id', 'tujuan pesanan']],
        'rute' => [['jadwal', 'route_id', 'jadwal'], ['perjalanan', 'route_id', 'riwayat perjalanan']],
        'kendaraan' => [['jadwal', 'vehicle_id', 'jadwal'], ['perjalanan', 'vehicle_id', 'riwayat perjalanan']],
        'jadwal' => [['perjalanan', 'schedule_id', 'riwayat perjalanan'], ['pesanan', 'schedule_id', 'pesanan tiket']],
        'users' => [['jadwal', 'driver_id', 'penugasan supir'], ['perjalanan', 'driver_id', 'riwayat perjalanan'],
            ['pesanan', 'user_id', 'pesanan tiket'], ['tiket', 'passenger_id', 'tiket penumpang']],
        'informasi' => [],
    ];

    private const OWNED_ROWS = [
        'rute' => [['rute_halte', 'route_id']],
        'jadwal' => [['jadwal_hari', 'schedule_id']],
        'users' => [['auth_sessions', 'user_id'], ['email_otps', 'user_id'], ['kode_pendamping', 'user_id'],
            ['notifikasi', 'user_id'], ['verifikasi_pendidikan', 'user_id'], ['masukan', 'user_id']],
    ];

    public function delete(string $table, string $id): void
    {
        abort_unless(array_key_exists($table, self::DEPENDENCIES), 404);
        try {
            DB::transaction(function () use ($table, $id) {
                $query = DB::table($table)->where('id', $id);
                if ($table === 'users') {
                    $query->whereIn('role', ['penumpang', 'sopir']);
                }
                abort_unless((clone $query)->lockForUpdate()->first(), 404, 'Data tidak ditemukan.');
                foreach (self::DEPENDENCIES[$table] as [$dependent, $column, $label]) {
                    abort_if(DB::table($dependent)->where($column, $id)->exists(), 409,
                        'Data masih digunakan oleh '.$label.'. Hapus atau ubah relasi tersebut terlebih dahulu.');
                }
                foreach (self::OWNED_ROWS[$table] ?? [] as [$owned, $column]) {
                    DB::table($owned)->where($column, $id)->delete();
                }
                $query->delete();
            }, 3);
        } catch (QueryException $error) {
            if (($error->errorInfo[1] ?? null) === 1451 || str_contains(strtolower($error->getMessage()), 'foreign key constraint')) {
                abort(409, 'Data masih dirujuk oleh data lain. Penghapusan dibatalkan.');
            }
            throw $error;
        }
    }
}
