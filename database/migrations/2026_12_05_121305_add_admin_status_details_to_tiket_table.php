<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tiket', function (Blueprint $table) {

            $table->string('admin_status_reason', 250)
                ->nullable();

            $table->timestamp('admin_status_updated_at')
                ->nullable();

            $table->unsignedBigInteger('admin_status_updated_by')
                ->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('tiket', function (Blueprint $table) {

            $table->dropColumn([
                'admin_status_reason',
                'admin_status_updated_at',
                'admin_status_updated_by'
            ]);
        });
    }
};