<main id="main-content" class="service-container commerce-main live-checkout" data-live-checkout="{{ $stage }}">
<x-ticket-steps :step="$stage === 'struk' ? 3 : 2" />
<div class="ticket-hero"><div><p class="service-eyebrow">PERJALANAN SMARTSTOP</p><h1>{{ $stage === 'struk' ? 'Tiket perjalananmu.' : 'Selesaikan pembayaran.' }}</h1><p>{{ $stage === 'struk' ? 'Tunjukkan kode tiket kepada supir saat naik.' : 'Periksa pesanan dan pilih langkah pembayaran.' }}</p></div><span class="ticket-hero-icon"><x-icon name="{{ $stage === 'struk' ? 'ticket' : 'shield' }}" /></span></div>
@if($user?->role !== 'penumpang')<section class="service-empty"><h2>Masuk untuk melihat pesanan</h2><p>Pesanan hanya tersedia di akun pemiliknya.</p><a class="service-button" href="{{ route('auth.masuk') }}">Masuk</a></section>@else
<div class="commerce-page-actions"><span>Informasi pesanan tersimpan di akunmu.</span><button class="service-button secondary small" type="button" data-checkout-reload>Perbarui status</button></div>
<p class="commerce-message" data-checkout-status role="status" hidden></p>
<div class="ticket-workspace commerce-workspace"><section class="ticket-form-card"><div data-checkout-content aria-live="polite"><p>Memuat pesanan…</p></div></section><aside class="ticket-summary"><div class="ticket-summary-title"><div><h2>Ringkasan pesanan</h2><p>Data dari pesananmu</p></div><x-icon name="ticket" /></div><div data-checkout-summary></div><a href="{{ route('tiket') }}" class="service-button secondary ticket-continue">Kembali ke tiket</a></aside></div>
@endif
</main>
