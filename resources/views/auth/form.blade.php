@php
    $requestedType = old('category', request()->query('tipe'));
    $accountType = in_array($requestedType, ['pelajar', 'mahasiswa'], true) ? 'pelajar' : 'umum';
    $email = old('email', session('auth.pending_email', ''));
    $headings = [
        'masuk' => [
            'Selamat datang kembali',
            $role === 'penumpang'
                ? ($accountType === 'pelajar' ? 'Masuk sebagai Pelajar untuk mengakses tarif pelajar.' : 'Masuk sebagai Penumpang Umum untuk melanjutkan perjalananmu.')
                : 'Masuk ke portal '.($role === 'admin' ? 'admin' : 'supir').' SmartStop.',
        ],
        'daftar' => ['Buat akun SmartStop', 'Pilih tipe akun (Umum atau Pelajar) dan verifikasi kode OTP lewat Gmail/email.'],
        'pulihkan' => ['Pulihkan kata sandi', 'Kami akan mengirimkan kode OTP ke Gmail/email jika akun memenuhi syarat.'],
        'verifikasi' => ['Verifikasi emailmu', 'Masukkan kode OTP 6 digit yang dikirim ke Gmail/email '.($email !== '' ? $email : 'kamu').'.'],
        'reset' => ['Buat kata sandi baru', 'Gunakan kode OTP pemulihan dari Gmail/email dan kata sandi baru.'],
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
<form method="post" action="{{ route('auth.submit',['action'=>$action]) }}">@csrf
@if($role === 'penumpang' && in_array($mode,['masuk','daftar']))
<fieldset class="auth-type-fieldset">
    <legend>Tipe akun</legend>
    <div class="auth-type-switch" role="radiogroup" aria-label="Tipe akun penumpang" data-auth-type-group data-auth-mode="{{ $mode }}">
        <label class="auth-type-option"><input type="radio" name="category" value="umum" @checked($accountType === 'umum')><span><strong>Umum</strong><small>Tarif reguler</small></span></label>
        <label class="auth-type-option"><input type="radio" name="category" value="pelajar" @checked($accountType === 'pelajar')><span><strong>Pelajar</strong><small>Tarif pelajar</small></span></label>
    </div>
</fieldset>
@endif
@if($mode === 'daftar')<label for="name">Nama lengkap</label><input id="name" name="name" value="{{ old('name') }}" autocomplete="name" maxlength="100" required><label for="phone">Nomor HP / WhatsApp <span class="auth-optional">(Opsional · tanpa OTP)</span></label><input id="phone" name="phone" type="tel" value="{{ old('phone') }}" autocomplete="tel" placeholder="08xxxxxxxxxx" pattern="[+0-9\s-]{8,20}"><p class="ticket-helper" data-auth-type-note>{{ $accountType === 'pelajar' ? 'Akun terdaftar sebagai Pelajar. Kode OTP verifikasi hanya dikirim ke Gmail/email.' : 'Akun terdaftar sebagai Umum. Nomor HP tidak memakai OTP; kode OTP hanya dikirim ke Gmail/email.' }}</p>@endif
<label for="email">{{ $role === 'penumpang' ? 'Email (Gmail)' : 'Email' }}</label><input id="email" name="email" type="email" value="{{ $email }}" autocomplete="email" maxlength="254" placeholder="nama@gmail.com" required>
@if($mode === 'daftar')<small class="ticket-helper">Kode OTP 6 digit akan dikirim ke Gmail/email ini untuk mengaktifkan akun.</small>@endif
@if($mode === 'verifikasi')<div class="auth-otp-info"><p>Kode OTP berlaku 5 menit dan hanya dikirim via email/Gmail (nomor HP tidak memakai OTP).</p>@if(config('app.env') === 'local' && config('smartstop.otp_mode') === 'console')<small>Mode lokal (<code>OTP_MODE=console</code>): lihat kode OTP di <code>storage/logs/laravel.log</code>, atau isi SMTP Gmail + ubah <code>OTP_MODE=email</code> di <code>.env</code> untuk kirim ke inbox Gmail.</small>@endif</div>@endif
@if(in_array($mode,['verifikasi','reset']))<label for="otp">Kode OTP (6 digit)</label><input id="otp" name="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="123456" required>@endif
@if(in_array($mode,['masuk','daftar','reset']))<label for="password">{{ $mode === 'reset' ? 'Kata sandi baru' : 'Kata sandi' }}</label><div class="password"><input id="password" name="password" type="password" minlength="8" maxlength="72" autocomplete="{{ $mode === 'masuk' ? 'current-password' : 'new-password' }}" required><button id="lihat" type="button" data-toggle-password="password">Lihat</button></div>@endif
@if($mode === 'masuk')<a id="lupa" href="{{ route('auth.pulihkan') }}">Lupa kata sandi?</a>@endif
<button class="primary" type="submit">{{ match($mode){'daftar'=>'Buat akun & kirim OTP','pulihkan'=>'Kirim kode OTP','verifikasi'=>'Verifikasi email','reset'=>'Simpan kata sandi',default=>'Masuk'} }}</button>
</form>
@if($mode === 'verifikasi')<form method="post" action="{{ route('auth.submit',['action'=>'resend']) }}">@csrf<input type="hidden" name="email" value="{{ $email }}"><button class="service-text-button" type="submit">Kirim ulang OTP ke email</button></form>@endif
<div class="switch">@if($role === 'penumpang')<p><a href="{{ route('admin.login') }}">Masuk sebagai admin</a> · <a href="{{ route('supir.login') }}">Masuk sebagai supir</a></p>@else<a href="{{ route('auth.masuk') }}">Masuk sebagai penumpang</a>@endif</div>
</div></section></main></body></html>
