<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TransitTestSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment('local', 'testing'), 403);
        DB::transaction(function () {
            $driver = User::firstOrCreate(['email' => 'driver-transit-test@example.test'], [
                'name' => 'Supir Uji', 'role' => 'sopir', 'category' => 'umum', 'status' => 'aktif',
                'password_hash' => Str::random(48), 'email_verified_at' => now(),
            ]);
            $this->call(TarifSeeder::class);
            $stops = ['HLT-TEST0001' => 'Terminal Bulupitu', 'HLT-TEST0002' => 'Terminal Jompo', 'HLT-TEST0003' => 'Terminal Bukateja'];
            DB::table('rute')->insertOrIgnore(['id' => 'TEST-K1', 'name' => 'Koridor uji Bulupitu–Bukateja', 'area' => 'Banyumas–Purbalingga', 'direction' => 'Pergi', 'status' => 'Aktif']);
            $index = 0;
            foreach ($stops as $id => $name) {
                DB::table('halte')->insertOrIgnore(['id' => $id, 'name' => $name, 'type' => 'Terminal bus', 'area' => $index === 0 ? 'Banyumas' : 'Purbalingga']);
                DB::table('rute_halte')->insertOrIgnore(['route_id' => 'TEST-K1', 'stop_id' => $id, 'urutan' => ++$index]);
            }
            DB::table('kendaraan')->insertOrIgnore(['id' => 'BUS-TEST', 'name' => 'Armada uji', 'plate_number' => 'TEST 0001', 'capacity' => 30]);
            DB::table('jadwal')->insertOrIgnore(['id' => 'JAD-TEST', 'route_id' => 'TEST-K1', 'vehicle_id' => 'BUS-TEST', 'driver_id' => $driver->id, 'departure_time' => '23:55', 'arrival_time' => '23:59', 'status' => 'Aktif']);
            foreach (['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'] as $day) {
                DB::table('jadwal_hari')->insertOrIgnore(['schedule_id' => 'JAD-TEST', 'day' => $day]);
            }
        });
    }
}
