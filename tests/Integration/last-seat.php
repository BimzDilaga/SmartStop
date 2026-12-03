<?php

// Run against the local, migrated smartstop_backend_test database after TransitTestSeeder.
use App\Models\User;
use App\Services\TicketService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

require dirname(__DIR__, 2).'/vendor/autoload.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (!app()->environment('local', 'testing') || DB::connection()->getDriverName() !== 'mysql' || DB::connection()->getDatabaseName() !== 'smartstop_backend_test') {
    throw new RuntimeException('Gunakan database MySQL lokal smartstop_backend_test.');
}

if (($argv[1] ?? '') === 'buyer') {
    echo "ready\n";
    flush();
    if (trim((string) fgets(STDIN)) !== 'reserve') {
        exit(1);
    }
    try {
        app(TicketService::class)->reserve((int) $argv[3], ['request_key' => (string) Str::uuid(), 'schedule_id' => $argv[2],
            'service_date' => now()->addDay()->toDateString(), 'origin_id' => 'HLT-TEST0001', 'destination_id' => 'HLT-TEST0003']);
        echo "reserved\n";
    } catch (HttpException $e) {
        echo $e->getStatusCode()."\n";
    }
    exit;
}

$id = 'TEST-'.Str::upper(Str::random(12));
$users = [];
$workers = [];
try {
    $template = DB::table('jadwal')->where('id', 'JAD-TEST')->first();
    if (!$template) {
        throw new RuntimeException('Jalankan TransitTestSeeder lebih dahulu.');
    }
    DB::table('kendaraan')->insert(['id' => $id, 'name' => 'Bus uji serentak', 'plate_number' => $id, 'capacity' => 1]);
    DB::table('jadwal')->insert([...(array) $template, 'id' => $id, 'vehicle_id' => $id]);
    DB::table('jadwal_hari')->insert(['schedule_id' => $id, 'day' => now()->addDay()->locale('id')->dayName]);
    for ($i = 0; $i < 2; $i++) {
        $users[] = $user = User::create(['name' => 'Pembeli uji', 'email' => Str::uuid().'@example.test', 'role' => 'penumpang',
            'category' => 'umum', 'status' => 'aktif', 'password_hash' => Str::random(40)]);
        $process = proc_open([PHP_BINARY, __FILE__, 'buyer', $id, (string) $user->id], [['pipe','r'], ['pipe','w'], STDERR], $pipes);
        if (!$process) {
            throw new RuntimeException('Proses pembeli gagal dimulai.');
        }
        $workers[] = [$process, $pipes];
        if (trim((string) fgets($pipes[1])) !== 'ready') {
            throw new RuntimeException('Koneksi pembeli gagal disiapkan.');
        }
    }
    foreach ($workers as [, $pipes]) {
        fwrite($pipes[0], "reserve\n");
        fflush($pipes[0]);
    }
    $results = [];
    foreach ($workers as [, $pipes]) {
        $results[] = trim((string) fgets($pipes[1]));
    }
    sort($results);
    $orders = DB::table('pesanan')->where('schedule_id', $id)->pluck('id');
    if ($results !== ['409', 'reserved'] || $orders->count() !== 1 || DB::table('tiket')->whereIn('order_id', $orders)->count() !== 1) {
        throw new RuntimeException('Kapasitas gagal dijaga: '.json_encode($results));
    }
    echo "Lulus: dua koneksi, satu kursi, satu tiket, satu penolakan 409.\n";
} finally {
    foreach ($workers as [$process, $pipes]) {
        fclose($pipes[0]);
        fclose($pipes[1]);
        proc_close($process);
    }
    DB::transaction(function () use ($id, $users) {
        $orders = DB::table('pesanan')->where('schedule_id', $id);
        DB::table('tiket')->whereIn('order_id', (clone $orders)->select('id'))->delete();
        $orders->delete();
        DB::table('jadwal_hari')->where('schedule_id', $id)->delete();
        DB::table('jadwal')->where('id', $id)->delete();
        DB::table('kendaraan')->where('id', $id)->delete();
        User::whereIn('id', array_map(fn ($user) => $user->id, $users))->delete();
    });
}
