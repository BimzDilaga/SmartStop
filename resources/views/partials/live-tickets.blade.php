<main class="service-container" id="main-content">
<h1>Tiket perjalanan</h1>
@if($user?->role !== 'penumpang')
<p>Masuk sebagai penumpang untuk memesan dan melihat tiket.</p><a href="{{ route('auth.masuk') }}" class="service-button">Masuk</a>
@else
<section class="ticket-form-card">
<form data-live-booking>
<label>Tanggal perjalanan <input type="date" name="service_date" value="{{ now('Asia/Jakarta')->format('Y-m-d') }}" required></label>
<label>Jadwal dan armada <select name="schedule_id" required></select></label>
<label>Halte asal <select name="origin_id" required></select></label>
<label>Halte tujuan <select name="destination_id" required></select></label>
<p>Tiket utama untuk {{ $user->name }}. Pilih cara pembayaran pesanan.</p>
<label>Metode pembayaran <select name="payment_method">@if(config('midtrans.server_key'))<option value="midtrans">Bayar online melalui Midtrans</option>@endif<option value="cash">Tunai saat naik</option></select></label>
<details><summary>Tambah teman perjalanan</summary>
<p>Isi nama untuk tarif umum. Untuk memakai verifikasi akun teman, masukkan juga kode pendamping miliknya.</p>
@for($i=1;$i<=4;$i++)
<label>Nama teman {{ $i }} <input name="friend" maxlength="100"></label>
<label>Kode pendamping {{ $i }} <input name="proof" maxlength="32" autocomplete="off"></label>
@endfor
</details>
<button class="service-button" type="submit">Pesan tiket</button>
<p role="status" data-order-status></p>
</form></section>
<section class="ticket-form-card"><h2>Tiket saya</h2><div data-orders></div></section>
<section class="ticket-form-card"><h2>Kode pendamping saya</h2><p>Berikan kode sekali pakai ini kepada orang yang memesankan tiketmu. Berlaku 15 menit.</p><button type="button" data-proof>Buat kode</button> <output data-proof-result></output></section>
@endif
</main>
