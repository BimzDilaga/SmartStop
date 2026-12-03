<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kendaraan', function (Blueprint $table) {
            $table->string('id', 24)->primary();
            $table->string('name', 100);
            $table->string('plate_number', 20)->unique();
            $table->unsignedSmallInteger('capacity');
            $table->enum('status', ['Tersedia', 'Beroperasi', 'Perawatan'])->default('Tersedia');
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('jadwal', function (Blueprint $table) {
            $table->string('id', 24)->primary();
            $table->string('route_id', 24);
            $table->string('vehicle_id', 24);
            $table->foreignId('driver_id')->constrained('users');
            $table->time('departure_time');
            $table->time('arrival_time');
            $table->enum('status', ['Draf', 'Aktif'])->default('Draf');
            $table->boolean('active')->default(true);
            $table->timestamps();

            $table->foreign('route_id')->references('id')->on('rute');
            $table->foreign('vehicle_id')->references('id')->on('kendaraan');
        });

        Schema::create('jadwal_hari', function (Blueprint $table) {
            $table->id();
            $table->string('schedule_id', 24);
            $table->enum('day', ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']);

            $table->foreign('schedule_id')->references('id')->on('jadwal')->cascadeOnDelete();
            $table->unique(['schedule_id', 'day']);
        });

        Schema::create('tarif', function (Blueprint $table) {
            $table->id();
            $table->enum('category', ['umum', 'pelajar', 'mahasiswa'])->unique();
            $table->unsignedInteger('nominal');
            $table->timestamp('updated_at')->nullable()->useCurrent()->useCurrentOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tarif');
        Schema::dropIfExists('jadwal_hari');
        Schema::dropIfExists('jadwal');
        Schema::dropIfExists('kendaraan');
    }
};
