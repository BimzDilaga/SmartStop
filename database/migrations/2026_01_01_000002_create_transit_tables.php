<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('halte', function (Blueprint $table) {
            $table->string('id', 24)->primary();
            $table->string('name', 100);
            $table->enum('type', ['Terminal bus', 'Halte portabel']);
            $table->enum('area', ['Banyumas', 'Purbalingga']);
            $table->string('address', 500)->default('');
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            $table->boolean('verified')->default(false);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('rute', function (Blueprint $table) {
            $table->string('id', 24)->primary();
            $table->string('name', 100);
            $table->string('area', 100);
            $table->enum('direction', ['Pergi', 'Pulang']);
            $table->unsignedSmallInteger('duration')->nullable();
            $table->enum('status', ['Draf', 'Aktif'])->default('Draf');
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('rute_halte', function (Blueprint $table) {
            $table->id();
            $table->string('route_id', 24);
            $table->string('stop_id', 24);
            $table->unsignedSmallInteger('urutan');

            $table->foreign('route_id')->references('id')->on('rute')->cascadeOnDelete();
            $table->foreign('stop_id')->references('id')->on('halte');
            $table->unique(['route_id', 'stop_id']);
            $table->unique(['route_id', 'urutan']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rute_halte');
        Schema::dropIfExists('rute');
        Schema::dropIfExists('halte');
    }
};
