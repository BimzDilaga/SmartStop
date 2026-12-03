<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TarifSeeder extends Seeder
{
    public function run(): void
    {
        $rows = [
            ['category' => 'umum', 'nominal' => 4000],
            ['category' => 'pelajar', 'nominal' => 2000],
            ['category' => 'mahasiswa', 'nominal' => 2000],
        ];

        foreach ($rows as $row) {
            DB::table('tarif')->updateOrInsert(
                ['category' => $row['category']],
                ['nominal' => $row['nominal'], 'updated_at' => now()]
            );
        }
    }
}
