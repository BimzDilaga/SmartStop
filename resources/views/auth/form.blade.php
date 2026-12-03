@php
    $headings = ['masuk'=>['Selamat datang kembali','Masuk untuk melanjutkan perjalananmu.'],'daftar'=>['Buat akun SmartStop','Daftar dan verifikasi email untuk mulai menggunakan akun.'],'pulihkan'=>['Pulihkan kata sandi','Kami akan mengirimkan kode OTP jika akun memenuhi syarat.'],'verifikasi'=>['Verifikasi emailmu','Masukkan kode OTP enam digit yang dikirim ke emailmu.'],'reset'=>['Buat kata sandi baru','Gunakan kode OTP pemulihan dan kata sandi baru.']];
    [$heading,$intro] = $headings[$mode];
    $action = match($mode) { 'daftar'=>'register','pulihkan'=>'forgot','verifikasi'=>'verify','reset'=>'reset', default=>$role === 'admin' ? 'admin' : ($role === 'sopir' ? 'supir' : 'login') };
    $email = old('email', session('auth.pending_email', ''));
@endphp
<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="csrf-token" content="{{ csrf_token() }}"><title>{{ $heading }} · SmartStop</title>@vite(['resources/css/app.css','resources/js/app.js'])</head>
<body class="auth-page" data-page="auth"><a class="skip" href="#akun">Langsung ke formulir</a><main><div class="poster"><img src="{{ asset('images/poster-'.($mode === 'daftar' ? '30' : (in_array($mode,['pulihkan','reset']) ? '32' : '29')).'.png') }}" alt="Ilustrasi layanan bus SmartStop"></div><section id="akun"><div class="panel"><a class="back-home" href="{{ route('home') }}">Kembali ke beranda</a><h1>{{ $heading }}</h1><p id="intro">{{ $intro }}</p>
@if($role !== 'penumpang')<p class="auth-role">Portal {{ $role === 'admin' ? 'admin' : 'supir' }}</p>@endif
@if(session('notice'))<p class="auth-notice" role="status">{{ session('notice') }}</p>@endif
@if($errors->any())<div class="ticket-errors" role="alert"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>@endif
@if($role === 'penumpang' && in_array($mode,['masuk','daftar']))<nav aria-label="Pilihan akun"><a href="{{ route('auth.masuk') }}" @if($mode === 'masuk') aria-current="page" @endif>Masuk</a><a href="{{ route('auth.daftar') }}" @if($mode === 'daftar') aria-current="page" @endif>Daftar</a></nav>@endif
<form method="post" action="{{ route('auth.submit',['action'=>$action]) }}">@csrf
@if($mode === 'daftar')<label for="name">Nama lengkap</label><input id="name" name="name" value="{{ old('name') }}" autocomplete="name" maxlength="100" required><label for="phone">Nomor WhatsApp</label><input id="phone" name="phone" type="tel" value="{{ old('phone') }}" autocomplete="tel" placeholder="08xxxxxxxxxx" pattern="[+0-9\s-]{8,20}"><p class="ticket-helper">Akun terdaftar sebagai umum. Pengajuan tarif pelajar atau mahasiswa tersedia setelah email diverifikasi.</p>@endif
<label for="email">Email</label><input id="email" name="email" type="email" value="{{ $email }}" autocomplete="email" maxlength="254" required>
@if(in_array($mode,['verifikasi','reset']))<label for="otp">Kode OTP</label><input id="otp" name="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required>@endif
@if(in_array($mode,['masuk','daftar','reset']))<label for="password">{{ $mode === 'reset' ? 'Kata sandi baru' : 'Kata sandi' }}</label><div class="password"><input id="password" name="password" type="password" minlength="8" maxlength="72" autocomplete="{{ $mode === 'masuk' ? 'current-password' : 'new-password' }}" required><button id="lihat" type="button" data-toggle-password="password">Lihat</button></div>@endif
@if($mode === 'masuk')<a id="lupa" href="{{ route('auth.pulihkan') }}">Lupa kata sandi?</a>@endif
<button class="primary" type="submit">{{ match($mode){'daftar'=>'Buat akun','pulihkan'=>'Kirim kode OTP','verifikasi'=>'Verifikasi email','reset'=>'Simpan kata sandi',default=>'Masuk'} }}</button>
</form>
@if($mode === 'verifikasi')<form method="post" action="{{ route('auth.submit',['action'=>'resend']) }}">@csrf<input type="hidden" name="email" value="{{ $email }}"><button class="service-text-button" type="submit">Kirim ulang OTP</button></form>@endif
<div class="switch">@if($role === 'penumpang')<p><a href="{{ route('admin.login') }}">Masuk sebagai admin</a> · <a href="{{ route('supir.login') }}">Masuk sebagai supir</a></p>@else<a href="{{ route('auth.masuk') }}">Masuk sebagai penumpang</a>@endif</div>
</div></section></main></body></html>
