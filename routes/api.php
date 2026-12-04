<?php

use App\Http\Controllers\Api\AdminAccountController;
use App\Http\Controllers\Api\AdminDashboardController;
use App\Http\Controllers\Api\AdminFareController;
use App\Http\Controllers\Api\AdminFeedbackController;
use App\Http\Controllers\Api\AdminInformationController;
use App\Http\Controllers\Api\AdminRouteController;
use App\Http\Controllers\Api\AdminScheduleController;
use App\Http\Controllers\Api\AdminStopController;
use App\Http\Controllers\Api\AdminVehicleController;
use App\Http\Controllers\Api\AdminVerificationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DriverController;
use App\Http\Controllers\Api\InboxController;
use App\Http\Controllers\Api\MobileServiceController;
use App\Http\Controllers\Api\PassengerBusController;
use App\Http\Controllers\Api\PassengerVerificationController;
use App\Http\Controllers\Api\PublicController;
use Illuminate\Support\Facades\Route;

// Public SmartStop API endpoints
Route::get('/', [PublicController::class, 'status']);
Route::get('/test-db', [PublicController::class, 'testDb']);
Route::get('/halte', [PublicController::class, 'halte']);
Route::get('/tarif', [PublicController::class, 'tarif']);
Route::get('/rute/cari', [PublicController::class, 'cariRute']);

Route::post('/midtrans/notification', [\App\Http\Controllers\Api\PaymentController::class, 'notification'])->middleware('throttle:120,1');

// Authentication API (rate-limited 30/15m + origin-verified)
Route::prefix('auth')
    ->middleware(['throttle:smartstop-auth', 'smartstop.origin'])
    ->group(function () {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/verify-email', [AuthController::class, 'verifyEmail']);
        Route::post('/resend-verification', [AuthController::class, 'resendVerification']);
        Route::post('/login', [AuthController::class, 'passengerLogin']);
        Route::post('/admin/login', [AuthController::class, 'adminLogin']);
        Route::post('/driver/login', [AuthController::class, 'driverLogin']);
        Route::get('/me', [AuthController::class, 'me'])->middleware('smartstop.auth');
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    });

// Admin API (session auth + admin role + origin verification)
Route::prefix('admin')
    ->middleware(['smartstop.auth', 'smartstop.role:admin', 'smartstop.origin'])
    ->group(function () {
        Route::get('/akun', [AdminAccountController::class, 'index']);
        Route::post('/akun', [AdminAccountController::class, 'store']);
        Route::put('/akun/{id}', [AdminAccountController::class, 'update']);
        Route::delete('/akun/{id}', [AdminAccountController::class, 'destroy']);

        Route::get('/halte', [AdminStopController::class, 'index']);
        Route::get('/halte/{id}', [AdminStopController::class, 'show']);
        Route::post('/halte', [AdminStopController::class, 'store']);
        Route::put('/halte/{id}', [AdminStopController::class, 'update']);
        Route::delete('/halte/{id}', [AdminStopController::class, 'destroy']);

        Route::get('/rute', [AdminRouteController::class, 'index']);
        Route::get('/rute/{id}', [AdminRouteController::class, 'show']);
        Route::post('/rute', [AdminRouteController::class, 'store']);
        Route::put('/rute/{id}', [AdminRouteController::class, 'update']);
        Route::delete('/rute/{id}', [AdminRouteController::class, 'destroy']);

        Route::get('/kendaraan', [AdminVehicleController::class, 'index']);
        Route::get('/kendaraan/{id}', [AdminVehicleController::class, 'show']);
        Route::post('/kendaraan', [AdminVehicleController::class, 'store']);
        Route::put('/kendaraan/{id}', [AdminVehicleController::class, 'update']);
        Route::delete('/kendaraan/{id}', [AdminVehicleController::class, 'destroy']);

        Route::get('/jadwal', [AdminScheduleController::class, 'index']);
        Route::get('/jadwal/{id}', [AdminScheduleController::class, 'show']);
        Route::post('/jadwal', [AdminScheduleController::class, 'store']);
        Route::put('/jadwal/{id}', [AdminScheduleController::class, 'update']);
        Route::delete('/jadwal/{id}', [AdminScheduleController::class, 'destroy']);

        Route::get('/tarif', [AdminFareController::class, 'index']);
        Route::get('/tarif/{category}', [AdminFareController::class, 'show']);
        Route::put('/tarif/{category}', [AdminFareController::class, 'update']);

        Route::get('/informasi', [AdminInformationController::class, 'index']);
        Route::get('/informasi/{id}', [AdminInformationController::class, 'show']);
        Route::post('/informasi', [AdminInformationController::class, 'store']);
        Route::put('/informasi/{id}', [AdminInformationController::class, 'update']);
        Route::delete('/informasi/{id}', [AdminInformationController::class, 'destroy']);

        Route::get('/masukan', [AdminFeedbackController::class, 'index']);
        Route::get('/masukan/{id}', [AdminFeedbackController::class, 'show']);
        Route::put('/masukan/{id}/status', [AdminFeedbackController::class, 'updateStatus']);
        Route::put('/masukan/{id}/tanggapan', [AdminFeedbackController::class, 'respond']);

        Route::get('/dashboard', [AdminDashboardController::class, 'index']);

        Route::get('/verifikasi', [AdminVerificationController::class, 'index']);
        Route::get('/verifikasi/{id}', [AdminVerificationController::class, 'show']);
        Route::get('/verifikasi/{id}/dokumen', [AdminVerificationController::class, 'document']);
        Route::put('/verifikasi/{id}/review', [AdminVerificationController::class, 'review']);
        Route::put('/verifikasi/{id}/revoke', [AdminVerificationController::class, 'revoke']);
    });

// Passenger Verification, Inbox, and Live Bus
Route::prefix('penumpang')
    ->middleware(['smartstop.auth', 'smartstop.role:penumpang', 'smartstop.origin'])
    ->group(function () {
        Route::get('/verifikasi', [PassengerVerificationController::class, 'index']);
        Route::post('/verifikasi', [PassengerVerificationController::class, 'store']);

        Route::get('/inbox', [InboxController::class, 'index']);
        Route::get('/inbox/unread-count', [InboxController::class, 'unreadCount']);
        Route::put('/inbox/dibaca-semua', [InboxController::class, 'markAllRead']);
        Route::put('/inbox/{id}/dibaca', [InboxController::class, 'markRead']);

        Route::post('/kode-pendamping', [\App\Http\Controllers\Api\TicketController::class, 'companionCode']);
        Route::post('/pesanan/{id}/bayar', [\App\Http\Controllers\Api\PaymentController::class, 'checkout'])->whereNumber('id');
        Route::post('/pesanan/{id}/pembayaran/periksa', [\App\Http\Controllers\Api\PaymentController::class, 'refresh'])->whereNumber('id');
        Route::get('/pesanan', [\App\Http\Controllers\Api\TicketController::class, 'index']);
        Route::post('/pesanan', [\App\Http\Controllers\Api\TicketController::class, 'store']);
        Route::get('/bus', [PassengerBusController::class, 'index']);
    });

// Mobile & Portal Service Routes
Route::prefix('layanan')->group(function () {
    Route::get('/koridor', [MobileServiceController::class, 'koridor']);
    Route::get('/jadwal', [MobileServiceController::class, 'jadwal']);

    Route::middleware(['smartstop.auth', 'smartstop.role:penumpang,sopir', 'smartstop.origin'])->group(function () {
        Route::get('/masukan', [MobileServiceController::class, 'listFeedback']);
        Route::post('/masukan', [MobileServiceController::class, 'submitFeedback']);
    });
});

// Driver Routes
Route::prefix('sopir')
    ->middleware(['smartstop.auth', 'smartstop.role:sopir', 'smartstop.origin'])
    ->group(function () {
        Route::get('/jadwal', [DriverController::class, 'schedules']);
        Route::get('/jadwal/{id}', [DriverController::class, 'scheduleDetail']);
        Route::get('/perjalanan', [DriverController::class, 'trips']);
        Route::post('/perjalanan/mulai', [DriverController::class, 'startTrip']);
        Route::post('/perjalanan/{id}/tiket', [DriverController::class, 'ticket']);
        Route::put('/perjalanan/{id}/halte', [DriverController::class, 'updateStop']);
        Route::put('/perjalanan/{id}/selesai', [DriverController::class, 'finishTrip']);
    });

// API 404 fallback
Route::fallback(function () {
    return response()->json([
        'message' => 'Endpoint tidak ditemukan',
    ], 404);
});
