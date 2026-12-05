<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tarif', function (Blueprint $table) {
            $table->string('category', 100)->change();
        });

        Schema::table('tarif', function (Blueprint $table) {
            $table->string('label', 100)->nullable()->unique();
        });

        foreach (DB::table('tarif')->get() as $fare) {
            DB::table('tarif')
                ->where('id', $fare->id)
                ->update([
                    'label' => ucfirst($fare->category)
                ]);
        }
    }

    public function down(): void
    {
        if (
            DB::table('tarif')
                ->whereNotIn('category', [
                    'umum',
                    'pelajar',
                    'mahasiswa'
                ])
                ->exists()
        ) {
            throw new RuntimeException(
                'Masih terdapat kategori tarif tambahan.'
            );
        }

        Schema::table('tarif', function (Blueprint $table) {
            $table->dropUnique(['label']);
            $table->dropColumn('label');
        });

        Schema::table('tarif', function (Blueprint $table) {
            $table->enum('category', [
                'umum',
                'pelajar',
                'mahasiswa'
            ])->change();
        });
    }
};