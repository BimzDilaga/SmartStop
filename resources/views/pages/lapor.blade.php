@extends('layouts.site', ['rootClass'=>'landing service-page report-page'])
@section('content')
@php
    $topics = [
        'fasilitas'=>['Fasilitas Halte (Peron/Rambu)', 'shelter'],
        'armada'=>['Armada Bus & Supir', 'bus'],
        'tiket'=>['Tiket & Pembayaran', 'ticket'],
        'kebersihan'=>['Kebersihan & Keamanan', 'shield'],
        'barang'=>['Barang Tertinggal (Lost & Found)', 'search'],
    ];
    $canReport = $user && in_array($user->role, ['penumpang','sopir'], true);
    $attachmentsEnabled = (bool) ($transit['feedback']['attachmentsEnabled'] ?? false);
    $feedbackStats = $transit['feedback']['statistics'] ?? [];
@endphp
<main id="main-content" class="report-main">
    <section class="report-intro" aria-labelledby="report-title"><h1 id="report-title">PUSAT LAPOR &amp; ASPIRASI</h1><p>Sampaikan laporan kerusakan fasilitas, kendala perjalanan, kebersihan armada,<br> hingga barang tertinggal di seluruh layanan halte & bus SmartStop.<br> Masukanmu membantu perjalanan bersama menjadi lebih nyaman.</p></section>
    <div class="report-stats" aria-label="Ringkasan layanan laporan">
        @foreach([
            ['PENYELESAIAN','99.2%','Tingkat penanganan bulan ini','check','completion'],
            ['KECEPATAN','13 Mnt','Rata-rata tanggapan lapangan','clock','responseTime'],
            ['AKTIVITAS','52+','Laporan selesai minggu ini','dashboard','resolvedThisWeek'],
            ['KESIAGAAN','24/7','Dispatcher & pengawas siaga','shield','serviceHours'],
            ['KONEKTIVITAS','100%','Terhubung ke tim koridor','network','connectivity'],
        ] as $stat)
        <div class="report-stat"><div><span>{{ $stat[0] }}</span><x-icon :name="$stat[3]" /></div><strong>{{ $feedbackStats[$stat[4]] ?? ($demo ? $stat[1] : '—') }}</strong><p>{{ $demo || isset($feedbackStats[$stat[4]]) ? $stat[2] : 'Informasi belum tersedia' }}</p></div>
        @endforeach
    </div>
    <p class="report-stat-note">{{ $demo ? 'Pratinjau desain · angka statistik adalah data contoh, bukan capaian layanan aktual.' : 'Statistik operasional akan tampil setelah tersedia dari operator.' }}</p>
    <div class="report-workspace">
        <section class="report-form-panel" aria-labelledby="report-form-heading" data-reveal>
            <div class="report-form-heading"><span class="report-icon"><x-icon name="message" /></span><h2 id="report-form-heading">Formulir Cepat Lapor Kendala Transit</h2></div>
            <form id="report-form" data-report-form data-authenticated="{{ $canReport ? 'true' : 'false' }}" data-admin="{{ $user?->role === 'admin' ? 'true' : 'false' }}" data-attachments="{{ $attachmentsEnabled ? 'true' : 'false' }}" method="post" action="/api/layanan/masukan" enctype="multipart/form-data">
                @csrf
                <fieldset class="report-category-field"><legend>1. PILIH KATEGORI KENDALA <span>*</span></legend><div class="report-categories">@foreach($topics as $value=>$topic)<label class="report-category"><input type="radio" name="topic" value="{{ $value }}" @checked($loop->first) required><span><x-icon :name="$topic[1]" />{{ $topic[0] }}</span></label>@endforeach</div></fieldset>
                <label class="report-field" for="report-location">2. LOKASI KEJADIAN (HALTE / KORIDOR / ID BUS) <span>*</span></label><div class="report-input-wrap"><x-icon name="pin" /><input id="report-location" name="location" maxlength="200" placeholder="Contoh: Terminal Bulupitu atau bus TJ-04" value="{{ mb_substr((string) request()->query('halte',''),0,200) }}" required autocomplete="off"></div>
                <div class="report-time-urgency"><div><label class="report-field" for="report-time">3. WAKTU KEJADIAN <small>WIB</small></label><div class="report-input-wrap"><x-icon name="clock" /><input id="report-time" type="datetime-local" name="incident_at" required aria-describedby="report-time-help"></div><span class="visually-hidden" id="report-time-help">Waktu kejadian dalam zona Waktu Indonesia Barat.</span></div><fieldset class="report-urgency-field"><legend>TINGKAT URGENSI</legend><div class="report-urgencies"><label><input type="radio" name="urgency" value="standar" checked><span>Standar</span></label><label class="report-urgent"><input type="radio" name="urgency" value="mendesak"><span>! Mendesak</span></label></div></fieldset></div>
                <p class="report-urgency-note" data-report-urgent-note hidden>Untuk bantuan segera, hubungi petugas terdekat. Formulir ini bukan saluran respons darurat langsung.</p>
                <div class="report-detail-heading"><label class="report-field" for="report-details">4. RINCIAN KENDALA / LAPORAN <span>*</span></label><small data-report-char-count>0 / 4.000</small></div><textarea id="report-details" name="details" rows="4" maxlength="4000" placeholder="Ceritakan kejadian secara rinci: apa yang terjadi, titik lokasi, dan kondisi yang perlu ditangani." required></textarea>
                <label class="report-field" for="report-evidence">5. UNGGAH FOTO BUKTI KEJADIAN <small>(OPSIONAL)</small></label>
                <div class="report-upload {{ $attachmentsEnabled ? '' : 'is-unavailable' }}" data-report-dropzone><input id="report-evidence" type="file" name="evidence" accept="image/jpeg,image/png,image/webp" @disabled(!$attachmentsEnabled) aria-describedby="report-evidence-help"><div class="report-upload-content"><span class="report-upload-icon"><x-icon name="upload" /></span><strong>{{ $attachmentsEnabled ? 'Tarik foto ke sini atau klik untuk unggah' : 'Unggah foto segera tersedia' }}</strong><p id="report-evidence-help">{{ $attachmentsEnabled ? 'JPG, PNG, atau WebP · maksimal 5 MB' : 'Untuk saat ini, jelaskan kejadian melalui kolom rincian.' }}</p></div><div class="report-file-preview" data-report-file-preview hidden><img alt="Pratinjau foto laporan" width="72" height="72"><div><strong data-report-file-name></strong><span>Foto siap dilampirkan</span></div><button type="button" data-report-remove-file aria-label="Hapus foto laporan">×</button></div></div>
                <div class="report-contact-heading"><label class="report-field" for="report-contact">6. KONTAK PELAPOR (WHATSAPP / EMAIL)</label><small>Opsional untuk tindak lanjut</small></div><div class="report-input-wrap"><x-icon name="user" /><input id="report-contact" name="contact" maxlength="160" placeholder="Nomor WhatsApp atau alamat email" aria-describedby="report-contact-help" autocomplete="off"></div><p class="report-contact-help" id="report-contact-help">Kontak boleh dikosongkan. Laporan tetap terhubung dengan akunmu.</p>
                @if(!$user)<p class="report-auth-note"><x-icon name="shield" /><span>Masuk ke akun untuk mengirim laporan dan melihat tanggapan operator.</span></p>@elseif(!$canReport)<p class="report-auth-note"><x-icon name="info" /><span>Akun admin meninjau laporan melalui dashboard pengelolaan.</span></p>@endif
                <p class="report-form-status" role="status" aria-live="polite" tabindex="-1" data-report-status hidden></p>
                <button class="report-submit" type="{{ $canReport ? 'submit' : 'button' }}" @if(!$canReport)data-report-login @endif><x-icon name="message" /><span>{{ $canReport ? 'Kirim Laporan Sekarang' : ($user ? 'Buka Pengelolaan Laporan' : 'Masuk untuk Kirim Laporan') }}</span></button>
                <p class="report-privacy"><x-icon name="shield" /> Laporan dan tanggapan dapat dilihat dari akunmu.</p><noscript><p class="report-auth-note">Aktifkan JavaScript untuk mengisi dan mengirim formulir laporan.</p></noscript>
            </form>
        </section>
        <aside class="report-assistance" aria-labelledby="report-assistance-heading" data-reveal>
            <div class="report-assistance-intro"><span class="report-assistance-badge"><x-icon name="message" /> AKSES BANTUAN LANGSUNG</span><h2 id="report-assistance-heading">Saluran Kontak Bantuan & Dispatcher</h2><p>Perlu penanganan saat ini juga? Hubungi petugas terdekat.<br> Kontak langsung operator akan tersedia setelah dikonfirmasi.</p></div>
            <div class="report-support-card"><span class="report-support-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 3h4l2 5-3 2c2 4 3 5 6 6l2-3 5 2v4c0 2-3 3-5 2C8 19 4 15 3 7c0-2 0-4 2-4Z"/></svg></span><h3>Hotline Bantuan Koridor</h3><p>Saluran telepon operator untuk bantuan perjalanan dan kendala layanan SmartStop.</p><div class="report-support-actions"><span class="report-support-placeholder">Segera tersedia</span><button type="button" disabled><x-icon name="clock" /> Nomor belum tersedia</button></div></div>
            <div class="report-support-card report-support-whatsapp"><span class="report-support-icon"><x-icon name="message" /></span><h3>WhatsApp Dispatcher Cepat</h3><p>Hubungi petugas melalui WhatsApp setelah nomor layanan resmi diumumkan.</p><div class="report-support-actions"><span class="report-support-placeholder">Segera tersedia</span><button type="button" disabled><x-icon name="message" /> Kontak belum tersedia</button></div></div>
        </aside>
    </div>
    @if($canReport)<section class="report-history" aria-labelledby="report-history-heading" data-reveal><div class="report-history-heading"><div><span class="report-assistance-badge">TINDAK LANJUT</span><h2 id="report-history-heading">Laporan &amp; tanggapan untukmu</h2></div><button type="button" data-report-refresh>Perbarui laporan <x-icon name="clock" /></button></div><div data-report-history><p class="report-history-empty">Memuat laporanmu…</p></div></section>@endif
</main>
<dialog id="report-success-dialog" class="report-success-dialog" aria-labelledby="report-success-heading" aria-describedby="report-success-description"><button class="picker-close" type="button" data-close-dialog aria-label="Tutup konfirmasi laporan">×</button><span class="report-success-icon"><x-icon name="check" /></span><p>LAPORAN TERKIRIM</p><h2 id="report-success-heading">Terima kasih sudah peduli.</h2><p id="report-success-description">Laporanmu sudah diterima. Pantau status dan tanggapan operator melalui daftar laporanmu.</p><button class="report-submit" type="button" data-close-dialog>Lihat laporan saya <span aria-hidden="true">→</span></button></dialog>
@endsection
