<?php

// Persiapan lokal saja. Tidak melakukan migrasi, seed, atau koneksi database.
$root = dirname(__DIR__);
// An old Vite-only .env.local shadows Laravel's .env under artisan serve.
// Archive it in place; do not copy DB/mail secrets between environment files.
$legacyPath = $root.'/.env.local';
if (file_exists($legacyPath)) {
    preg_match_all('/^([A-Z][A-Z0-9_]*)[ \t]*=/m', file_get_contents($legacyPath), $legacyKeys);
    $onlyVite = count($legacyKeys[1]) > 0 && count(array_filter($legacyKeys[1], fn ($key) => !str_starts_with($key, 'VITE_'))) === 0;
    if ($onlyVite) {
        $backupPath = $root.'/.env.react-legacy';
        if (file_exists($backupPath)) throw new RuntimeException('Arsip .env.react-legacy sudah ada; pindahkan konfigurasi Vite secara manual.');
        if (!rename($legacyPath, $backupPath)) throw new RuntimeException('Konfigurasi Vite lama belum dapat diarsipkan.');
    }
}
foreach (['bootstrap/cache', 'storage/logs', 'storage/framework/cache/data', 'storage/framework/sessions', 'storage/framework/views'] as $directory) {
    $path = $root.'/'.$directory;
    if (! is_dir($path) && ! mkdir($path, 0775, true) && ! is_dir($path)) {
        throw new RuntimeException('Tidak dapat membuat direktori runtime Laravel.');
    }
}
$path = $root.'/.env';
if (! file_exists($path)) {
    copy($root.'/.env.example', $path);
}
$contents = file_get_contents($path);
foreach (['APP_KEY' => 'base64:'.base64_encode(random_bytes(32)), 'OTP_SECRET' => bin2hex(random_bytes(32))] as $name => $value) {
    if (preg_match('/^'.preg_quote($name, '/').'[ \t]*=[ \t]*([^\r\n]*)/m', $contents, $match)) {
        if (trim($match[1], " \t\r\n\"'") !== '') {
            continue;
        }
        $contents = preg_replace('/^'.preg_quote($name, '/').'[ \t]*=[^\r\n]*/m', $name.'='.$value, $contents, 1);
    } else {
        $contents .= "\n".$name.'='.$value."\n";
    }
}
file_put_contents($path, $contents, LOCK_EX);
echo "Runtime Laravel siap. .env yang sudah ada dipertahankan; key kosong dilengkapi. Database tidak diubah.\n";
