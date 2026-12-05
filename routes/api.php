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
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\TicketController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AdminPurchaseController;



// ==========================================
// PUBLIC API
// ==========================================

Route::get('/', [PublicController::class, 'status']);
Route::get('/test-db', [PublicController::class, 'testDb']);
Route::get('/halte', [PublicController::class, 'halte']);
Route::get('/tarif', [PublicController::class, 'tarif']);
Route::get('/rute/cari', [PublicController::class, 'cariRute']);


// ==========================================
// MIDTRANS NOTIFICATION
// ==========================================

Route::post('/midtrans/notification', [
    PaymentController::class, 'notification'
])->middleware('throttle:120,1');


// ==========================================
// AUTHENTICATION API
// ==========================================

Route::prefix('auth')
    ->middleware([
        'throttle:smartstop-auth',
        'smartstop.origin'
    ])
    ->group(function () {

        Route::post('/register', [
            AuthController::class, 'register'
        ]);

        Route::post('/verify-email', [
            AuthController::class, 'verifyEmail'
        ]);

        Route::post('/resend-verification', [
            AuthController::class, 'resendVerification'
        ]);

        Route::post('/login', [
            AuthController::class, 'passengerLogin'
        ]);

        Route::post('/admin/login', [
            AuthController::class, 'adminLogin'
        ]);

        Route::post('/driver/login', [
            AuthController::class, 'driverLogin'
        ]);

        Route::get('/me', [
            AuthController::class, 'me'
        ])->middleware('smartstop.auth');

        Route::post('/logout', [
            AuthController::class, 'logout'
        ]);

        Route::post('/forgot-password', [
            AuthController::class, 'forgotPassword'
        ]);

        Route::post('/reset-password', [
            AuthController::class, 'resetPassword'
        ]);
    });


// ==========================================
// ADMIN API
// ==========================================

Route::prefix('admin')
    ->middleware([
        'smartstop.auth',
        'smartstop.role:admin',
        'smartstop.origin'
    ])
    ->group(function () {

        // ==================================
        // DASHBOARD
        // ==================================

        Route::get('/dashboard', [
            AdminDashboardController::class, 'index'
        ]);

// ==================================
// RIWAYAT PEMBELIAN
// ==================================

Route::get('/riwayat-pembelian', [
    AdminPurchaseController::class, 'index'
]);

Route::get('/riwayat-pembelian/{id}/tiket', [
    AdminPurchaseController::class, 'tickets'
])->whereNumber('id');

Route::put('/riwayat-pembelian/{id}/tiket/{code}/status', [
    AdminPurchaseController::class, 'updateStatus'
])->whereNumber('id')->whereUuid('code');
Route::post('/riwayat-pembelian/{id}/tiket/{code}/batalkan', [AdminPurchaseController::class, 'cancelTicket'])->whereNumber('id')->whereUuid('code');
        // ==================================
        // CRUD KELOLA AKUN
        // ==================================

        Route::post('/akun/{id}/verifikasi-email', [AdminAccountController::class, 'verifyEmail']);

        Route::get('/akun', [
            AdminAccountController::class, 'index'
        ]);

        Route::post('/akun', [
            AdminAccountController::class, 'store'
        ]);

        Route::put('/akun/{id}', [
            AdminAccountController::class, 'update'
        ]);

        Route::delete('/akun/{id}', [
            AdminAccountController::class, 'destroy'
        ]);


        // ==================================
        // CRUD TITIK SINGGAH
        // ==================================

        Route::get('/halte', [
            AdminStopController::class, 'index'
        ]);

        Route::get('/halte/{id}', [
            AdminStopController::class, 'show'
        ]);

        Route::post('/halte', [
            AdminStopController::class, 'store'
        ]);

        Route::put('/halte/{id}', [
            AdminStopController::class, 'update'
        ]);

        Route::delete('/halte/{id}', [
            AdminStopController::class, 'destroy'
        ]);


        // ==================================
        // CRUD KELOLA RUTE
        // ==================================

        Route::get('/rute', [
            AdminRouteController::class, 'index'
        ]);

        Route::get('/rute/{id}', [
            AdminRouteController::class, 'show'
        ]);

        Route::post('/rute', [
            AdminRouteController::class, 'store'
        ]);

        Route::put('/rute/{id}', [
            AdminRouteController::class, 'update'
        ]);

        Route::delete('/rute/{id}', [
            AdminRouteController::class, 'destroy'
        ]);


        // ==================================
        // CRUD KELOLA KENDARAAN
        // ==================================

        Route::get('/kendaraan', [
            AdminVehicleController::class, 'index'
        ]);

        Route::get('/kendaraan/{id}', [
            AdminVehicleController::class, 'show'
        ]);

        Route::post('/kendaraan', [
            AdminVehicleController::class, 'store'
        ]);

        Route::put('/kendaraan/{id}', [
            AdminVehicleController::class, 'update'
        ]);

        Route::delete('/kendaraan/{id}', [
            AdminVehicleController::class, 'destroy'
        ]);


        // ==================================
        // CRUD KELOLA JADWAL
        // ==================================

        Route::get('/jadwal', [
            AdminScheduleController::class, 'index'
        ]);

        Route::get('/jadwal/{id}', [
            AdminScheduleController::class, 'show'
        ]);

        Route::post('/jadwal', [
            AdminScheduleController::class, 'store'
        ]);

        Route::put('/jadwal/{id}', [
            AdminScheduleController::class, 'update'
        ]);

        Route::delete('/jadwal/{id}', [
            AdminScheduleController::class, 'destroy'
        ]);


        // ==================================
        // CRUD KELOLA TARIF
        // ==================================

        // ==================================
// CRUD KELOLA TARIF
// ==================================

Route::get('/tarif', [
    AdminFareController::class, 'index'
]);

Route::get('/tarif/{id}', [
    AdminFareController::class, 'show'
])->whereNumber('id');

Route::post('/tarif', [
    AdminFareController::class, 'store'
]);

Route::put('/tarif/{id}', [
    AdminFareController::class, 'update'
])->whereNumber('id');

Route::delete('/tarif/{id}', [
    AdminFareController::class, 'destroy'
])->whereNumber('id');

        // ==================================
        // CRUD INFORMASI LAYANAN
        // ==================================

        Route::get('/informasi', [
            AdminInformationController::class, 'index'
        ]);

        Route::get('/informasi/{id}', [
            AdminInformationController::class, 'show'
        ]);

        Route::post('/informasi', [
            AdminInformationController::class, 'store'
        ]);

        Route::put('/informasi/{id}', [
            AdminInformationController::class, 'update'
        ]);

        Route::delete('/informasi/{id}', [
            AdminInformationController::class, 'destroy'
        ]);


        // ==================================
        // KRITIK DAN SARAN
        // ==================================

        Route::get('/masukan', [
            AdminFeedbackController::class, 'index'
        ]);

        Route::get('/masukan/{id}', [
            AdminFeedbackController::class, 'show'
        ]);

        Route::put('/masukan/{id}/status', [
            AdminFeedbackController::class, 'updateStatus'
        ]);

        Route::put('/masukan/{id}/tanggapan', [
            AdminFeedbackController::class, 'respond'
        ]);


        // ==================================
        // VERIFIKASI PENDIDIKAN
        // ==================================

        Route::get('/verifikasi', [
            AdminVerificationController::class, 'index'
        ]);

        Route::get('/verifikasi/{id}', [
            AdminVerificationController::class, 'show'
        ]);

        Route::get('/verifikasi/{id}/pratinjau', [AdminVerificationController::class, 'preview']);

        Route::get('/verifikasi/{id}/dokumen', [
            AdminVerificationController::class, 'document'
        ]);

        Route::put('/verifikasi/{id}/review', [
            AdminVerificationController::class, 'review'
        ]);

        Route::put('/verifikasi/{id}/revoke', [
            AdminVerificationController::class, 'revoke'
        ]);
    });


// ==========================================
// PENUMPANG API
// ==========================================

Route::prefix('penumpang')
    ->middleware([
        'smartstop.auth',
        'smartstop.role:penumpang',
        'smartstop.origin'
    ])
    ->group(function () {

        // ==================================
        // VERIFIKASI PENDIDIKAN
        // ==================================

        Route::get('/verifikasi', [
            PassengerVerificationController::class, 'index'
        ]);

        Route::post('/verifikasi', [
            PassengerVerificationController::class, 'store'
        ]);


        // ==================================
        // INBOX DAN NOTIFIKASI
        // ==================================

        Route::get('/inbox', [
            InboxController::class, 'index'
        ]);

        Route::get('/inbox/unread-count', [
            InboxController::class, 'unreadCount'
        ]);

        Route::put('/inbox/dibaca-semua', [
            InboxController::class, 'markAllRead'
        ]);

        Route::put('/inbox/{id}/dibaca', [
            InboxController::class, 'markRead'
        ]);


        // ==================================
        // KODE PENDAMPING
        // ==================================

        Route::post('/kode-pendamping', [
            TicketController::class, 'companionCode'
        ]);


        // ==================================
        // PEMESANAN TIKET
        // ==================================

        Route::get('/pesanan', [
            TicketController::class, 'index'
        ]);

        Route::post('/pesanan', [
            TicketController::class, 'store'
        ]);


        // ==================================
        // PEMBAYARAN MIDTRANS
        // ==================================

        Route::post('/pesanan/{id}/bayar', [
            PaymentController::class, 'checkout'
        ])->whereNumber('id');

        Route::post('/pesanan/{id}/pembayaran/periksa', [
            PaymentController::class, 'refresh'
        ])->whereNumber('id');


        // ==================================
        // PANTAUAN BUS
        // ==================================

        Route::get('/bus', [
            PassengerBusController::class, 'index'
        ]);
    });


// ==========================================
// MOBILE DAN PORTAL SERVICES
// ==========================================

Route::prefix('layanan')->group(function () {

    Route::get('/koridor', [
        MobileServiceController::class, 'koridor'
    ]);

    Route::get('/jadwal', [
        MobileServiceController::class, 'jadwal'
    ]);

    Route::middleware([
        'smartstop.auth',
        'smartstop.role:penumpang,sopir',
        'smartstop.origin'
    ])->group(function () {

        Route::get('/masukan', [
            MobileServiceController::class, 'listFeedback'
        ]);

        Route::post('/masukan', [
            MobileServiceController::class, 'submitFeedback'
        ]);
    });
});


// ==========================================
// SOPIR API
// ==========================================

Route::prefix('sopir')
    ->middleware([
        'smartstop.auth',
        'smartstop.role:sopir',
        'smartstop.origin'
    ])
    ->group(function () {

        // Jadwal tugas sopir

        Route::get('/jadwal', [
            DriverController::class, 'schedules'
        ]);

        Route::get('/jadwal/{id}', [
            DriverController::class, 'scheduleDetail'
        ]);


        // Riwayat perjalanan

        Route::get('/perjalanan', [
            DriverController::class, 'trips'
        ]);


        // Mulai perjalanan

        Route::post('/perjalanan/mulai', [
            DriverController::class, 'startTrip'
        ]);


        // Validasi tiket penumpang

        Route::post('/perjalanan/{id}/tiket', [
            DriverController::class, 'ticket'
        ]);


        // Laporan kedatangan halte

        Route::put('/perjalanan/{id}/halte', [
            DriverController::class, 'updateStop'
        ]);


        // Selesaikan perjalanan

        Route::put('/perjalanan/{id}/selesai', [
            DriverController::class, 'finishTrip'
        ]);
    });


// ==========================================
// API FALLBACK - 404
// ==========================================

Route::fallback(function () {
    return response()->json([
        'message' => 'Endpoint tidak ditemukan',
    ], 404);
});
