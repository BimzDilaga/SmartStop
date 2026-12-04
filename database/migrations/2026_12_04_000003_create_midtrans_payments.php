<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pembayaran', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->unique()->constrained('pesanan');
            $table->string('provider_order_id', 50)->unique();
            $table->unsignedInteger('amount');
            $table->string('status', 24)->default('created');
            $table->text('snap_token')->nullable();
            $table->text('redirect_url')->nullable();
            $table->string('transaction_id', 100)->nullable()->unique();
            $table->string('payment_type', 50)->nullable();
            $table->boolean('needs_refund')->default(false);
            $table->timestamp('checked_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pembayaran');
    }
};
