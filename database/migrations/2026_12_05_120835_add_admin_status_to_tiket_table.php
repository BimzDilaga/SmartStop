<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tiket', function (Blueprint $table) {
            $table->string('admin_status', 16)->nullable();
            $table->string('admin_status_basis', 16)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('tiket', function (Blueprint $table) {
            $table->dropColumn([
                'admin_status',
                'admin_status_basis'
            ]);
        });
    }
};