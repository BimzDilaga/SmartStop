<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('registration_category', 20)->nullable();
        });
        DB::table('users')->whereIn('category', ['pelajar', 'mahasiswa'])
            ->update(['registration_category' => DB::raw('category')]);
        $pending = DB::table('verifikasi_pendidikan')->where('status', 'Menunggu')->pluck('user_id');
        $approved = DB::table('verifikasi_pendidikan')->where('status', 'Disetujui')->pluck('user_id');
        DB::table('users')->whereIn('id', $pending)->whereNotIn('id', $approved)->update(['category' => 'umum']);
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('registration_category'));
    }
};
