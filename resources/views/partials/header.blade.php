<header class="site-header" data-navbar>
    <a class="site-brand" href="{{ route('home') }}" aria-label="SmartStop · beranda"><span class="brand-symbol"><x-icon name="bus" /></span><span>Smart<span>Stop</span></span></a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-navigation" data-menu-toggle>Menu <span>+</span></button>
    <nav id="site-navigation" class="site-navigation" aria-label="Navigasi utama">
        @foreach(['jadwal' => 'Jadwal & rute', 'peta' => 'Peta halte', 'koridor' => 'Koridor bus', 'infrastruktur' => 'Infrastruktur', 'tiket' => 'Tiket', 'lapor' => 'Lapor'] as $key => $label)
            <a href="{{ route($key) }}" @if($page === $key || ($key === 'tiket' && in_array($page, ['pembayaran','struk']))) aria-current="page" @endif>{{ $label }}</a>
        @endforeach
    </nav>
    <a class="site-account" href="{{ $user ? route('profil') : route('auth.masuk') }}"><span class="person-icon" aria-hidden="true"></span><span>{{ $user ? ucfirst($category) : 'Login' }}</span></a>
</header>
