<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('informasi', function (Blueprint $table) {
            $table->string('id', 24)->primary();
            $table->string('title', 150);
            $table->enum('category', ['Pengumuman', 'Perubahan Jadwal', 'Perubahan Rute', 'Gangguan Layanan']);
            $table->text('content');
            $table->enum('status', ['Draf', 'Dipublikasikan'])->default('Draf');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamp('published_at')->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('masukan', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->enum('category', ['Kritik', 'Saran', 'Keluhan', 'Lainnya']);
            $table->string('subject', 150);
            $table->text('message');
            $table->enum('status', ['Baru', 'Diproses', 'Ditanggapi'])->default('Baru');
            $table->text('response')->nullable();
            $table->foreignId('responded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('responded_at')->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('verifikasi_pendidikan', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->enum('category', ['pelajar', 'mahasiswa']);
            $table->string('institution', 150);
            $table->string('student_number', 50);
            $table->string('document_name', 255);
            $table->string('document_mime', 100);
            $table->unsignedInteger('document_size');
            $table->binary('document_data');
            $table->enum('status', ['Menunggu', 'Disetujui', 'Ditolak', 'Dicabut'])->default('Menunggu');
            $table->text('admin_note')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->foreignId('revoked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('revoked_at')->nullable();
            $table->text('revoke_reason')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status']);
        });

        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE verifikasi_pendidikan MODIFY document_data LONGBLOB NOT NULL');
        }

        Schema::create('notifikasi', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 50);
            $table->string('title', 150);
            $table->text('message');
            $table->unsignedBigInteger('reference_id')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'is_read', 'created_at']);
        });

        Schema::create('perjalanan', function (Blueprint $table) {
            $table->id();
            $table->string('schedule_id', 24);
            $table->string('route_id', 24);
            $table->string('vehicle_id', 24);
            $table->foreignId('driver_id')->constrained('users');
            $table->date('service_date');
            $table->enum('status', ['Berjalan', 'Selesai'])->default('Berjalan');
            $table->string('last_stop_id', 24)->nullable();
            $table->timestamp('started_at')->useCurrent();
            $table->timestamp('finished_at')->nullable();

            $table->foreign('schedule_id')->references('id')->on('jadwal');
            $table->foreign('route_id')->references('id')->on('rute');
            $table->foreign('vehicle_id')->references('id')->on('kendaraan');
            $table->foreign('last_stop_id')->references('id')->on('halte');
            $table->unique(['schedule_id', 'service_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('perjalanan');
        Schema::dropIfExists('notifikasi');
        Schema::dropIfExists('verifikasi_pendidikan');
        Schema::dropIfExists('masukan');
        Schema::dropIfExists('informasi');
    }
};
