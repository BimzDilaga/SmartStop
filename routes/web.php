<?php

use App\Http\Controllers\Web\AdminPageController;
use App\Http\Controllers\Web\AuthController;
use App\Http\Controllers\Web\PageController;
use App\Http\Controllers\Web\TicketPreviewController;
use Illuminate\Support\Facades\Route;

Route::get('/', [PageController::class, 'show'])->name('home');
Route::get('/status-armada', [PageController::class, 'fleet'])->name('fleet.snapshot');
foreach (['jadwal' => 'beranda', 'peta-halte' => 'peta', 'koridor' => 'koridor', 'infrastruktur' => 'infrastruktur', 'tiket' => 'tiket', 'pembayaran' => 'pembayaran', 'struk' => 'struk', 'lapor' => 'lapor'] as $path => $page) {
    Route::get('/'.$path, [PageController::class, 'show'])->defaults('page', $page)->name($page === 'beranda' ? 'jadwal' : $page);
}
foreach (['profil' => 'profil', 'verifikasi-pendidikan' => 'verifikasi', 'inbox' => 'inbox'] as $path => $page) {
    Route::get('/'.$path, [PageController::class, 'show'])->defaults('page', $page)->middleware($page === 'profil' ? 'web.role:penumpang,sopir,admin' : 'web.role:penumpang')->name($page);
}
Route::get('/supir', [PageController::class, 'show'])->defaults('page', 'supir')->middleware('web.role:sopir')->name('supir');
foreach (['masuk' => 'masuk', 'daftar' => 'daftar', 'pulihkan' => 'pulihkan', 'verifikasi-email' => 'verifikasi', 'reset-sandi' => 'reset'] as $path => $mode) {
    Route::get('/'.$path, [AuthController::class, 'form'])->defaults('mode', $mode)->name('auth.'.$mode);
}
Route::get('/admin/masuk', [AuthController::class, 'form'])->defaults('mode', 'masuk')->defaults('role', 'admin')->name('admin.login');
Route::get('/supir/masuk', [AuthController::class, 'form'])->defaults('mode', 'masuk')->defaults('role', 'sopir')->name('supir.login');
Route::post('/akun/{action}', [AuthController::class, 'submit'])->whereIn('action', ['login', 'admin', 'supir', 'register', 'verify', 'resend', 'forgot', 'reset', 'logout'])->middleware('throttle:smartstop-auth')->name('auth.submit');
Route::post('/tiket/tinjau', [TicketPreviewController::class, 'review'])->name('tiket.review');
Route::post('/pembayaran/simulasi', [TicketPreviewController::class, 'complete'])->name('tiket.complete');
Route::get('/admin/{module?}', [AdminPageController::class, 'show'])->middleware('web.role:admin')->name('admin.page');
Route::get('/demo/admin/{module?}', [AdminPageController::class, 'show'])->name('admin.demo');
