@php
    $requestedType = old('category', request()->query('tipe'));
    $accountType = in_array($requestedType, ['pelajar', 'mahasiswa'], true) ? 'pelajar' : 'umum';
    $email = old('email', session('auth.pending_email', ''));
    $headings = [
        'masuk' => [
            'Selamat datang kembali',
            $role === 'penumpang'
                ? ($accountType === 'pelajar' ? 'Masuk sebagai Pelajar / Mahasiswa untuk mengakses tarif pelajar.' : 'Masuk ke akunmu untuk melanjutkan.')
                : 'Masuk ke portal '.($role === 'admin' ? 'admin' : 'supir').' SmartStop.',
        ],
        'daftar' => ['Buat akun SmartStop', 'Daftar untuk memulai perjalananmu.'],
        'pulihkan' => ['Pulihkan kata sandi', 'Kami akan mengirimkan kode OTP ke Gmail/email jika akun memenuhi syarat.'],
        'verifikasi' => ['Verifikasi emailmu', 'Masukkan kode OTP 6 digit yang dikirim ke email '.($email !== '' ? $email : 'kamu').'.'],
        'reset' => ['Buat kata sandi baru', 'Gunakan kode OTP pemulihan dari email dan kata sandi baru.'],
    ];
    [$heading,$intro] = $headings[$mode];
    $action = match($mode) { 'daftar'=>'register','pulihkan'=>'forgot','verifikasi'=>'verify','reset'=>'reset', default=>$role === 'admin' ? 'admin' : ($role === 'sopir' ? 'supir' : 'login') };
    $poster = match (true) {
        in_array($mode, ['pulihkan', 'reset'], true) => '32',
        $role === 'penumpang' && in_array($mode, ['masuk', 'daftar'], true) && $accountType === 'pelajar' => '31',
        $mode === 'daftar' => '30',
        default => '29',
    };
@endphp
<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="csrf-token" content="{{ csrf_token() }}"><title>{{ $heading }} · SmartStop</title>@vite(['resources/css/app.css','resources/js/app.js'])</head>
<body class="auth-page" data-page="auth"><a class="skip" href="#akun">Langsung ke formulir</a><main><div class="poster"><img src="{{ asset('images/poster-'.$poster.'.png') }}" alt="Ilustrasi layanan bus SmartStop" data-auth-poster></div><section id="akun"><div class="panel"><a class="back-home" href="{{ route('home') }}">Kembali ke beranda</a><h1>{{ $heading }}</h1><p id="intro">{{ $intro }}</p>
@if($role !== 'penumpang')<p class="auth-role">Portal {{ $role === 'admin' ? 'admin' : 'supir' }}</p>@endif
@if(session('notice'))<p class="auth-notice" role="status">{{ session('notice') }}</p>@endif
@if($errors->any())<div class="ticket-errors" role="alert"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>@endif
@if($role === 'penumpang' && in_array($mode,['masuk','daftar']))<nav aria-label="Pilihan akun"><a href="{{ route('auth.masuk') }}" @if($mode === 'masuk') aria-current="page" @endif>Masuk</a><a href="{{ route('auth.daftar') }}" @if($mode === 'daftar') aria-current="page" @endif>Daftar</a></nav>@endif
<form method="post" action="{{ route('auth.submit',['action'=>$action]) }}" @if($mode === 'daftar') enctype="multipart/form-data" @endif>@csrf
@if($mode === 'daftar')<label for="name">Nama lengkap</label><input id="name" name="name" value="{{ old('name') }}" autocomplete="name" maxlength="100" placeholder="Nama sesuai identitas" required>@endif
@if($role === 'penumpang' && in_array($mode,['masuk','daftar']))
<fieldset class="auth-type-fieldset">
    <legend>Jenis akun</legend>
    <div class="auth-type-switch" role="radiogroup" aria-label="Jenis akun penumpang" data-auth-type-group data-auth-mode="{{ $mode }}">
        <label class="auth-type-option"><input type="radio" name="category" value="umum" @checked($accountType === 'umum')><span class="auth-type-card"><i class="auth-radio-dot" aria-hidden="true"></i><span><strong>Umum</strong><small>Untuk semua pengguna</small></span></span></label>
        <label class="auth-type-option"><input type="radio" name="category" value="pelajar" @checked($accountType === 'pelajar')><span class="auth-type-card"><i class="auth-radio-dot" aria-hidden="true"></i><span><strong>Pelajar / Mahasiswa</strong><small>{{ $mode === 'daftar' ? 'Verifikasi dengan kartu' : 'Akun tarif pelajar' }}</small></span></span></label>
    </div>
</fieldset>
@endif
@if($mode === 'daftar')
<div class="auth-card-field" data-auth-card-field @if($accountType !== 'pelajar') hidden @endif>
    <label for="institution">Nama sekolah / universitas</label>
    <input id="institution" name="institution" maxlength="150" value="{{ old('institution') }}" @disabled($accountType !== 'pelajar') @required($accountType === 'pelajar')>
    <label for="student_number">NIS / NIM</label>
    <input id="student_number" name="student_number" maxlength="50" value="{{ old('student_number') }}" @disabled($accountType !== 'pelajar') @required($accountType === 'pelajar')>
    <p class="ticket-helper">Tarif pendidikan berlaku setelah kartu disetujui admin.</p>
    <label for="document">Kartu pelajar / mahasiswa</label>
    <label class="student-card-dropzone auth-card-dropzone" for="document">
        <span class="auth-upload-badge"><x-icon name="upload" /></span>
        <span class="auth-upload-text"><strong data-file-label data-default-label="Pilih foto atau dokumen kartu">Pilih foto atau dokumen kartu</strong><small>JPG, PNG, atau PDF · maks. 5 MB</small></span>
        <input id="document" class="student-file-input" type="file" name="document" accept=".jpg,.jpeg,.png,.pdf" data-card-input @disabled($accountType !== 'pelajar') @required($accountType === 'pelajar')>
    </label>
</div>
@endif
<label for="email">Email</label><input id="email" name="email" type="email" value="{{ $email }}" autocomplete="email" maxlength="254" placeholder="nama@email.com" required>
@if($mode === 'daftar')<label for="phone">Nomor telepon <span class="auth-optional">(opsional · tanpa OTP)</span></label><input id="phone" name="phone" type="tel" value="{{ old('phone') }}" autocomplete="tel" placeholder="nomor anda" pattern="[+0-9\s-]{8,20}">@endif
@if($mode === 'verifikasi')<div class="auth-otp-info"><p>Kode OTP berlaku 5 menit dan dikirim ke email/Gmail (nomor telepon tidak memakai OTP).</p>@if(config('app.env') === 'local' && config('smartstop.otp_mode') === 'console')<small>Mode lokal (<code>OTP_MODE=console</code>): lihat kode OTP di <code>storage/logs/laravel.log</code>, atau isi SMTP Gmail + ubah <code>OTP_MODE=email</code> di <code>.env</code>.</small>@endif</div>@endif
@if(in_array($mode,['verifikasi','reset']))<label for="otp">Kode OTP (6 digit)</label><input id="otp" name="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="123456" required>@endif
@if(in_array($mode,['masuk','daftar','reset']))<label for="password">{{ $mode === 'reset' ? 'Kata sandi baru' : 'Kata sandi' }}</label><div class="password"><input id="password" name="password" type="password" minlength="8" maxlength="72" autocomplete="{{ $mode === 'masuk' ? 'current-password' : 'new-password' }}" placeholder="Masukkan kata sandi" required><button id="lihat" type="button" data-toggle-password="password">Lihat</button></div>@endif
@if($mode === 'masuk')<a id="lupa" href="{{ route('auth.pulihkan') }}">Lupa kata sandi?</a><p><a href="{{ url('/verifikasi-email') }}">Belum verifikasi email? Kirim ulang OTP</a></p>@endif
<button class="primary" type="submit">{{ match($mode){'daftar'=>'Buat akun','pulihkan'=>'Kirim kode OTP','verifikasi'=>'Verifikasi email','reset'=>'Simpan kata sandi',default=>'Masuk'} }}</button>
@if($mode === 'daftar')<p class="auth-terms">Dengan mendaftar, kamu menyetujui <strong>Syarat &amp; Ketentuan</strong> serta <strong>Kebijakan Privasi</strong>.</p>@endif
</form>
@if($mode === 'verifikasi')<form method="post" action="{{ route('auth.submit',['action'=>'resend']) }}">@csrf<label for="resend-email">Email untuk kirim ulang OTP</label><input id="resend-email" type="email" name="email" value="{{ $email }}" required><p>Kode berlaku 5 menit. Kirim ulang dapat diminta lagi setelah jeda 60 detik. Jika email gagal, hubungi admin untuk verifikasi manual.</p><button class="service-text-button" type="submit">Kirim ulang OTP ke email</button></form>@endif
<div class="switch">@if($role === 'penumpang')@if($mode === 'daftar')<p>Sudah punya akun? <a href="{{ route('auth.masuk') }}">Masuk sekarang</a></p>@elseif($mode === 'masuk')<p>Belum punya akun? <a href="{{ route('auth.daftar') }}">Daftar sekarang</a></p>@endif<p class="auth-role-links"><a href="{{ route('admin.login') }}">Masuk sebagai admin</a> · <a href="{{ route('supir.login') }}">Masuk sebagai supir</a></p>@else<a href="{{ route('auth.masuk') }}">Masuk sebagai penumpang</a>@endif</div>
</div></section></main></body></html>
