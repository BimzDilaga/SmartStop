<?php

use Illuminate\Support\Facades\Artisan;

Artisan::command('smartstop:status', function () {
    $this->info('SmartStop Laravel 11 Backend ready.');
})->purpose('Menampilkan status aplikasi SmartStop');
