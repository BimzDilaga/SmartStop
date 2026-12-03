<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('perjalanan', function (Blueprint $table) {
            $table->timestamp('reported_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('perjalanan', function (Blueprint $table) {
            $table->dropColumn('reported_at');
        });
    }
};
