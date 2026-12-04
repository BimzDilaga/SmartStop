<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The existing XAMPP schema uses INT UNSIGNED, fresh Laravel schemas use BIGINT.
        $reference = function (Blueprint $table, string $column, string $target) {
            $id = collect(Schema::getColumns($target))->firstWhere('name', 'id');
            $method = $id['type_name'] === 'int' ? 'unsignedInteger' : 'foreignId';
            return $table->$method($column);
        };
        Schema::create('pesanan', function (Blueprint $t) use ($reference) {
            $t->id();
            $reference($t, 'user_id', 'users');
            $t->foreign('user_id')->references('id')->on('users');
            $t->uuid('request_key');
            $t->char('request_hash', 64);
            $t->unique(['user_id', 'request_key']);
            $t->string('schedule_id', 24);
            $t->foreign('schedule_id')->references('id')->on('jadwal');
            $t->date('service_date');
            $t->index(['schedule_id', 'service_date']);
            $reference($t, 'trip_id', 'perjalanan')->nullable();
            $t->foreign('trip_id')->references('id')->on('perjalanan');
            foreach (['origin_id', 'destination_id'] as $column) {
                $t->string($column, 24);
                $t->foreign($column)->references('id')->on('halte');
            }
            $t->unsignedInteger('total');
            $t->timestamp('created_at')->useCurrent();
        });
        Schema::create('tiket', function (Blueprint $t) use ($reference) {
            $t->uuid('code')->primary();
            $t->foreignId('order_id')->constrained('pesanan');
            $reference($t, 'passenger_id', 'users')->nullable();
            $t->foreign('passenger_id')->references('id')->on('users');
            $t->string('name', 100);
            $t->string('category', 20);
            $t->unsignedInteger('fare');
            $t->string('status', 16)->default('reserved');
            $t->string('payment_method', 16)->default('cash');
            $t->string('payment_status', 16)->default('pending');
            $t->timestamp('boarded_at')->nullable();
            $t->timestamp('completed_at')->nullable();
        });
        Schema::create('kode_pendamping', function (Blueprint $t) use ($reference) {
            $reference($t, 'user_id', 'users')->primary();
            $t->foreign('user_id')->references('id')->on('users');
            $t->char('token_hash', 64)->unique();
            $t->timestamp('expires_at');
        });
        Schema::table('halte', function (Blueprint $t) {
            $t->json('facilities')->nullable();
            $t->string('photo_url', 1000)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('halte', fn (Blueprint $t) => $t->dropColumn(['facilities', 'photo_url']));
        Schema::dropIfExists('kode_pendamping');
        Schema::dropIfExists('tiket');
        Schema::dropIfExists('pesanan');
    }
};
