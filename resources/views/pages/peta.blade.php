@extends('layouts.site', ['rootClass'=>'landing stop-map-page station-page service-page'])
@section('content')
@php($previewAvailable = !$demo || config('smartstop.ticket_demo'))
<main id="main-content" class="station-main">
    <section class="station-hero" aria-labelledby="station-title">
        <div class="station-hero-top"><span class="station-badge"><x-icon name="shield" /> HALTE</span><button type="button" class="station-change" data-station-picker><x-icon name="search" /> Ganti halte</button></div>
        <h1 id="station-title">HALTE <span data-station-name>Terminal Bulupitu</span></h1>
        <p class="station-hero-description">Temukan titik singgahmu di koridor Purwokerto–Purbalingga.<br> Pantau perjalanan bus dan siapkan tiket dari halte pilihanmu.</p>
        <div class="station-stats">
            <div><span><x-icon name="bus" /> Status armada</span><strong data-station-fleet-count>—</strong><small>{{ $demo ? 'Armada pada data contoh' : 'Perjalanan yang sedang berjalan' }}</small></div>
            <div><span><x-icon name="clock" /> Kedatangan berikutnya</span><strong data-station-next>—</strong><small>Ke halte pilihanmu</small></div>
            <div><span><x-icon name="pin" /> Titik singgah</span><strong>{{ count(array_unique(array_merge([], ...array_column($transit['directions'], 'stops')))) }} Halte</strong><small>Dua arah perjalanan koridor</small></div>
            <div><span><x-icon name="ticket" /> Tarif perjalanan</span><strong>{{ isset($transit['fares']['umum']) ? 'Rp'.number_format($transit['fares']['umum'],0,',','.') : 'Belum tersedia' }}</strong><small>{{ isset($transit['fares']['pelajar']) ? 'Pelajar Rp'.number_format($transit['fares']['pelajar'],0,',','.') : 'Tarif menunggu informasi operator' }}</small></div>
        </div>
        <span class="station-source"><i></i> {{ $demo ? 'Pratinjau · data simulasi' : 'Status berdasarkan laporan supir' }}</span>
    </section>

    <div class="station-layout">
        <div class="station-left">
            <section class="station-panel station-map-panel" aria-labelledby="station-map-heading" data-reveal>
                <div class="station-panel-heading"><div><span class="station-icon"><x-icon name="map" /></span><h2 id="station-map-heading">Peta Lokasi & Koridor Terintegrasi</h2></div><a href="https://www.google.com/maps/search/?api=1&amp;query=Terminal+Bulupitu+Purwokerto" target="_blank" rel="noopener noreferrer" data-station-maps-link>Buka di Google Maps ↗</a></div>
                <div class="station-map-toolbar"><div class="station-view-switch" role="group" aria-label="Tampilan peta"><button type="button" data-station-view="area" aria-pressed="true">Peta area</button><button type="button" data-station-view="route" aria-pressed="false">Skema koridor</button></div><button type="button" class="station-text-button" data-station-picker><x-icon name="pin" /><span data-station-short-name>Terminal Bulupitu</span><span aria-hidden="true">⌄</span></button></div>
                <div class="station-map-frame">
                    <div class="station-area" data-station-area><iframe title="Peta area Purwokerto dari OpenStreetMap" src="https://www.openstreetmap.org/export/embed.html?bbox=109.22%2C-7.46%2C109.28%2C-7.40&amp;layer=mapnik" loading="lazy" referrerpolicy="no-referrer"></iframe><span class="station-area-caption">Area Purwokerto · posisi bus di Skema koridor</span></div>
                    <div class="station-route-view" data-station-route-view hidden><div class="station-route-drawing" data-station-drawing></div><span class="station-schematic-note">Urutan halte · bukan posisi GPS</span><div class="station-direction-switch" role="group" aria-label="Arah skema">@foreach($transit['directions'] as $direction)<button type="button" data-station-direction="{{ $direction['id'] }}" aria-pressed="{{ $loop->first ? 'true' : 'false' }}">{{ ($direction['kind'] ?? $direction['id']) === 'bukateja' ? 'Ke Bukateja' : 'Ke Bulupitu' }}</button>@endforeach</div></div>
                </div>
                <div class="station-facilities"><div class="station-facility-heading"><h3><x-icon name="shelter" /> Informasi Halte & Akses Perjalanan</h3><a href="{{ route('infrastruktur') }}">Lihat fasilitas ↗</a></div><div class="station-facility-tiles"><div><span>Titik singgah</span><strong data-station-kind>Terminal</strong></div><div><span>Arah perjalanan</span><strong data-station-route-name>Koridor 1</strong></div></div></div>
            </section>
            <section class="station-panel station-comfort" aria-labelledby="station-comfort-heading" data-reveal>
                <div class="station-comfort-heading"><div><h2 id="station-comfort-heading">Kualitas Lingkungan & Kenyamanan Halte</h2><p>{{ $demo ? 'Pratinjau informasi kenyamanan · data contoh' : 'Informasi lingkungan menunggu pembaruan operator' }}</p></div><x-icon name="network" /></div>
                <div class="station-comfort-grid"><div><span>Indeks Udara<br>(AQI)</span><x-icon name="globe" /><strong>{{ $demo ? '52' : '—' }} <small>{{ $demo ? 'Sedang' : 'Belum tersedia' }}</small></strong><div class="station-meter" role="img" aria-label="{{ $demo ? 'Contoh indeks udara 52' : 'Indeks udara belum tersedia' }}"><i style="--fill:{{ $demo ? '45%' : '0%' }}"></i></div></div><div><span>Suhu Area<br>Halte</span><x-icon name="info" /><strong>{{ $demo ? '24.5°' : '—' }} <small>{{ $demo ? 'Celsius' : '' }}</small></strong><p>{{ $demo ? 'Contoh pembacaan suhu' : 'Belum tersedia' }}</p></div><div><span>Akses Ramah<br>Difabel</span><x-icon name="access" /><strong>Informasi</strong><a href="{{ route('infrastruktur') }}">Lihat panduan fasilitas ↗</a></div></div>
            </section>
        </div>
        <aside class="station-panel station-departures" aria-labelledby="station-departures-heading" data-reveal>
            <div class="station-panel-heading"><div><span class="station-icon"><x-icon name="bus" /></span><div><h2 id="station-departures-heading">Papan Kedatangan Bus</h2><p>{{ $demo ? 'ESTIMASI SIMULASI HALTE' : 'PEMBARUAN LAPORAN SUPIR' }}</p></div></div><span class="station-live-dot" aria-hidden="true"></span></div>
            <div class="station-arrivals" data-station-arrivals></div>
            <p class="station-update" role="status" data-station-update>{{ $demo ? 'Pilih bus untuk melihat detail perjalanannya.' : 'Memuat laporan armada…' }}</p>
            <div class="station-selected-bus" data-station-selected-bus></div>
            @if($previewAvailable)<div class="station-booking"><span class="station-icon"><x-icon name="ticket" /></span><div><h3>Pesan dari halte ini</h3><p>Dari <strong data-station-book-from>halte pilihanmu</strong></p><button type="button" class="station-destination" data-station-destination aria-label="Pilih halte tujuan"><span data-station-book-to>Pilih tujuan</span><span aria-hidden="true">⌄</span></button><a class="station-primary" href="{{ route('tiket') }}" data-station-book>Pesan tiket <span aria-hidden="true">→</span></a></div></div>@endif
        </aside>
    </div>

    <section class="station-fleet-section" aria-labelledby="station-fleet-heading" data-reveal><div class="station-section-heading"><div><p class="station-eyebrow"><x-icon name="route" /> {{ $demo ? 'PRATINJAU PERJALANAN ARMADA' : 'STATUS PERJALANAN ARMADA' }}</p><h2 id="station-fleet-heading">Armada yang Menuju Halte Ini</h2></div>@if($demo)<button type="button" class="station-simulate" aria-pressed="false" data-station-simulate><span aria-hidden="true">▶</span> Jalankan simulasi</button>@endif</div><div class="station-fleet-grid" data-station-fleet></div></section>

    <section class="station-report" aria-label="Laporan kondisi halte" data-reveal><span class="station-report-icon"><x-icon name="message" /></span><div><h2>Lapor Kondisi Halte Cepat</h2><p>Bantu petugas menjaga kebersihan dan kenyamanan halte.</p></div><div class="station-report-actions"><a href="{{ route('lapor') }}" data-station-report="Kebersihan halte"><x-icon name="shield" /> Kebersihan halte</a><a href="{{ route('lapor') }}" data-station-report="Antrean padat"><x-icon name="user" /> Antrean padat</a></div></section>
    @if($dataError)<p class="station-data-error" role="status">{{ $dataError }}</p>@endif

    <dialog id="station-stop-dialog" class="picker-dialog stop-dialog" aria-labelledby="station-picker-title"><div class="picker-header"><div><h2 class="picker-title" id="station-picker-title">Pilih halte pantauan</h2><p>Cari titik singgah pada arah perjalananmu.</p></div><button type="button" class="picker-close" data-close-dialog aria-label="Tutup pilihan halte">×</button></div><div class="station-picker-directions" role="group" aria-label="Arah daftar halte">@foreach($transit['directions'] as $direction)<button type="button" data-station-list-direction="{{ $direction['id'] }}" aria-pressed="{{ $loop->first ? 'true' : 'false' }}">{{ $direction['title'] }}</button>@endforeach</div><div class="stop-search"><label class="visually-hidden" for="station-stop-query">Cari halte</label><input id="station-stop-query" type="search" placeholder="Cari halte atau terminal…" autocomplete="off" data-station-query><p role="status" data-station-count></p></div><div class="picker-content stop-options" data-station-options></div></dialog>
</main>
@endsection
