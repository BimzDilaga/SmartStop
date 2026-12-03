<!doctype html>
<html lang="id">
<head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="description" content="Rute, halte, dan informasi perjalanan SmartStop di Banyumas–Purbalingga.">
    <title>{{ $title ?? 'SmartStop' }} · SmartStop</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body data-page="{{ $page ?? 'beranda' }}">
<div class="{{ $rootClass ?? 'landing service-page service-'.$page }}">
    <a class="skip" href="#main-content">Langsung ke konten</a>
    @include('partials.header')
    @if(session('notice'))<div class="web-flash" role="status">{{ session('notice') }}</div>@endif
    @yield('content')
    @include('partials.footer')
</div>
@include('partials.picker')
<div id="toast" class="web-toast" role="status" aria-live="polite" hidden></div>
<script type="application/json" id="smartstop-data">{!! \Illuminate\Support\Js::encode(['transit' => $transit, 'category' => $category, 'user' => $user ? ['name' => $user->name, 'role' => $user->role, 'category' => $user->category] : null]) !!}</script>
</body>
</html>
