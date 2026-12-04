<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminHashingAndAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_password_is_automatically_hashed_with_bcrypt(): void
    {
        $plain = 'AdminSmartStop!2026';

        $admin = User::create([
            'name' => 'Admin SmartStop',
            'email' => 'admin@smartstop.local',
            'password_hash' => $plain,
            'role' => 'admin',
            'category' => 'umum',
            'status' => 'aktif',
            'email_verified_at' => now(),
        ]);

        $this->assertNotSame($plain, $admin->password_hash);
        $this->assertTrue(User::isPasswordHashed($admin->password_hash));
        $this->assertTrue(Hash::check($plain, $admin->password_hash));
    }

    public function test_admin_login_succeeds_with_hashed_password_and_sets_session_cookie(): void
    {
        $plain = 'AdminSmartStop!2026';

        User::create([
            'name' => 'Admin SmartStop',
            'email' => 'admin@smartstop.local',
            'password_hash' => Hash::make($plain, ['rounds' => 12]),
            'role' => 'admin',
            'category' => 'umum',
            'status' => 'aktif',
            'email_verified_at' => now(),
        ]);

        $response = $this->postJson('/api/auth/admin/login', [
            'email' => 'admin@smartstop.local',
            'password' => $plain,
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('message', 'Login berhasil')
            ->assertJsonPath('data.role', 'admin')
            ->assertCookie('smartstop_session');
    }

    public function test_creating_requested_admin_works_when_another_admin_exists(): void
    {
        User::create(['name' => 'Admin Demo', 'email' => 'demo@example.test', 'password_hash' => 'ExistingPassword123!',
            'role' => 'admin', 'category' => 'umum', 'status' => 'aktif']);
        config(['smartstop.admin.name' => 'Admin Tim', 'smartstop.admin.email' => 'tim@example.test', 'smartstop.admin.password' => 'TeamPassword123!']);
        $this->artisan('smartstop:create-admin')->assertExitCode(0);
        $this->postJson('/api/auth/admin/login', ['email' => 'tim@example.test', 'password' => 'TeamPassword123!'])->assertOk();
        $this->artisan('smartstop:create-admin')->assertExitCode(0);
        $this->assertDatabaseCount('users', 2);
    }

    public function test_legacy_unhashed_admin_password_is_rejected_until_hashed_by_artisan(): void
    {
        $legacyPlain = 'LegacyPlain12345';

        $id = DB::table('users')->insertGetId([
            'name' => 'Legacy Admin',
            'email' => 'legacy@smartstop.local',
            'password_hash' => $legacyPlain,
            'role' => 'admin',
            'category' => 'umum',
            'status' => 'aktif',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->postJson('/api/auth/admin/login', [
            'email' => 'legacy@smartstop.local',
            'password' => $legacyPlain,
        ])->assertStatus(401);

        $this->artisan('smartstop:hash-admins')->assertExitCode(0);

        $updated = DB::table('users')->where('id', $id)->first();
        $this->assertTrue(User::isPasswordHashed($updated->password_hash));
        $this->assertTrue(Hash::check($legacyPlain, $updated->password_hash));

        $this->postJson('/api/auth/admin/login', [
            'email' => 'legacy@smartstop.local',
            'password' => $legacyPlain,
        ])->assertStatus(200);
    }
    public function test_node_bcrypt_admin_password_can_login_and_is_upgraded(): void
    {
        $hash = '$2b$'.substr(Hash::make('LegacyNode123!'), 4);
        $id = DB::table('users')->insertGetId(['name' => 'Admin Node', 'email' => 'node@example.test', 'password_hash' => $hash,
            'role' => 'admin', 'category' => 'umum', 'status' => 'aktif']);
        $this->postJson('/api/auth/admin/login', ['email' => 'node@example.test', 'password' => 'LegacyNode123!'])->assertOk();
        $this->assertTrue(Hash::check('LegacyNode123!', DB::table('users')->where('id', $id)->value('password_hash')));
        $this->postJson('/api/auth/admin/login', ['email' => 'node@example.test', 'password' => 'WrongPassword123!'])->assertUnauthorized();
    }

}
