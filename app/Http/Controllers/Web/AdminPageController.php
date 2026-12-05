<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\TransitViewData;
use Illuminate\Http\Request;

class AdminPageController extends Controller
{
    public const MODULES = [
        'dashboard' => ['Dashboard', 'dashboard'],
        'jadwal' => ['Kelola Jadwal', 'clock'],
        'rute' => ['Kelola Rute', 'route'],
        'halte' => ['Titik Singgah', 'pin'],
        'kendaraan' => ['Kelola Kendaraan', 'bus'],
        'tarif' => ['Kelola Tarif', 'ticket'],
        'riwayat-pembelian' => ['Riwayat Pembelian', 'ticket'],
        'informasi' => ['Info Layanan', 'globe'],
        'masukan' => ['Kritik dan Saran', 'message'],
        'akun' => ['Kelola Akun', 'user'],
        'verifikasi' => ['Verifikasi Pendidikan', 'shield'],
    ];

    public function show(
        Request $request,
        TransitViewData $data,
        string $module = 'dashboard'
    ) {
        abort_unless(
            isset(self::MODULES[$module]),
            404
        );

        $adminDemo = $request->is('demo/admin*');

        if ($adminDemo) {
            abort_unless(
                app()->environment(['local', 'testing']) &&
                config('smartstop.demo_admin', false),
                404
            );
        }

        $context = $data->data($request);

        return response()->view('admin.index', [
            ...$context,

            'module' => $module,

            'modules' => self::MODULES,

            'title' => self::MODULES[$module][0],

            'adminDemo' => $adminDemo,

            'adminFixtures' => $adminDemo
                ? json_decode(
                    file_get_contents(
                        resource_path('data/admin-demo.json')
                    ),
                    true
                )
                : null,

        ])->header('Cache-Control', 'private, no-store');
    }
}