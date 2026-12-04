import { context, escapeHtml as e } from '../lib/http.js';
import { openDialog, closeDialog } from './site.js';
import { locateBus, stationArrival, incomingBuses, stationBooking } from '../domain/station.js';

const busIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="3" width="14" height="16" rx="3"/><path d="M5 12h14M8 19v2m8-2v2M8 16h.01M16 16h.01M9 6h6"/></svg>';
const point = (index, count) => { const t = count > 1 ? index / (count - 1) : 0; return { x: 9 + t * 82, y: 77 - t * 56 + Math.sin(t * Math.PI * 2) * 5 }; };

export function initStationMap() {
  if (document.body.dataset.page !== 'peta') return;
  const data = context.transit || {}, directions = data.directions || [];
  let fleet = data.fleet || [];
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  let selectedBus = fleet.find(bus => String(bus.id) === params.get('bus'));
  let directionId = String(directions.find(route => String(route.id) === (params.get('arah') || String(selectedBus?.direction)))?.id ?? directions[0]?.id ?? '');
  let stopName = directions.find(route => String(route.id) === directionId)?.stops.find(name => name === params.get('halte')) || directions.find(route => String(route.id) === directionId)?.stops[0] || '';
  let busId = selectedBus ? String(selectedBus.id) : '';
  let destination, listDirection = directionId, pickerMode = 'station', simulation, poll, requestPending = false, cardSignature = '';
  const controller = new AbortController();
  const route = () => directions.find(item => String(item.id) === directionId);
  const selected = () => fleet.find(bus => String(bus.id) === busId);
  const occupancy = bus => Number.isInteger(bus.passengers) ? `${bus.passengers}/${bus.capacity || '—'} penumpang` : 'Jumlah penumpang belum tersedia';
  const reportTime = bus => bus.reportedAt && Number.isFinite(Date.parse(bus.reportedAt)) ? new Date(bus.reportedAt).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) + ' WIB' : data.demo ? 'Data contoh' : 'Waktu belum tersedia';

  function setView(view) {
    $('[data-station-area]').hidden = view !== 'area';
    $('[data-station-route-view]').hidden = view !== 'route';
    document.querySelectorAll('[data-station-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.stationView === view)));
  }
  function chooseBus(id, revealRoute = false) {
    const bus = fleet.find(item => String(item.id) === String(id));
    if (!bus) return;
    busId = String(bus.id);
    if (directionId !== String(bus.direction)) { directionId = String(bus.direction); buildDiagram(); }
    if (revealRoute) setView('route');
    render();
  }
  function chooseStop(name, direction) {
    stopName = name; directionId = String(direction); destination = undefined; cardSignature = '';
    const incoming = incomingBuses(fleet, stopName, directions, data.demo);
    busId = incoming[0] ? String(incoming[0].bus.id) : '';
    buildDiagram(); render();
    const url = new URL(location.href); url.searchParams.set('halte', stopName); url.searchParams.set('arah', directionId); url.searchParams.delete('bus');
    history.replaceState(null, '', url);
  }
  function buildDiagram() {
    const current = route(), drawing = $('[data-station-drawing]');
    if (!current?.stops.length) { drawing.innerHTML = '<p class="station-empty">Skema rute belum tersedia.</p>'; return; }
    const points = current.stops.map((name, index) => ({ ...point(index, current.stops.length), name, index }));
    const landmarks = points.filter(p => p.name === stopName || p.index === 0 || p.index === points.length - 1 || p.index % Math.max(1, Math.floor(points.length / 4)) === 0);
    drawing.innerHTML = `<svg class="station-map-art" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="station-grid" width="52" height="52" patternUnits="userSpaceOnUse"><path d="M52 0H0V52" fill="none" stroke="#dce9ed"/></pattern></defs><rect width="1000" height="600" fill="#eff5f5"/><rect width="1000" height="600" fill="url(#station-grid)"/><path d="M410-30c-10 120 220 108 164 256S360 407 422 650" stroke="#cde8ef" stroke-width="34" fill="none"/><path d="M-20 500H260L385 380H700L1020 155M-20 155H295L400 265H1020M260-20V170L350 300V660M760-20V320L930 485V660" fill="none" stroke="white" stroke-width="13"/><polyline points="${points.map(p => p.x * 10 + ',' + p.y * 6).join(' ')}" fill="none" stroke="white" stroke-width="14"/><polyline class="station-route-line" pathLength="1" points="${points.map(p => p.x * 10 + ',' + p.y * 6).join(' ')}" fill="none" stroke="#008abc" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>${points.map(p => `<circle data-station-dot="${p.index}" cx="${p.x * 10}" cy="${p.y * 6}" r="4" fill="white" stroke="#008abc" stroke-width="2"/>`).join('')}</svg><span class="station-region">PURWOKERTO — PURBALINGGA</span><div>${landmarks.map(p => `<button type="button" class="station-map-pin ${p.x > 72 ? 'label-left' : ''}" style="left:${p.x}%;top:${p.y}%" data-station-pin="${p.index}" aria-label="Pilih halte ${e(p.name)}"><span>◎</span><strong>${e(p.name)}</strong></button>`).join('')}</div><div data-station-map-buses></div>`;
  }
  function renderDiagram() {
    const current = route(), layer = $('[data-station-map-buses]');
    if (!layer || !current) return;
    const index = current.stops.indexOf(stopName);
    document.querySelectorAll('[data-station-direction]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.stationDirection === directionId)));
    document.querySelectorAll('[data-station-dot]').forEach(dot => dot.setAttribute('r', Number(dot.dataset.stationDot) === index ? 8 : 4));
    document.querySelectorAll('[data-station-pin]').forEach(pin => pin.setAttribute('aria-pressed', String(Number(pin.dataset.stationPin) === index)));
    const buses = fleet.filter(bus => String(bus.direction) === directionId && locateBus(bus, directions));
    [...layer.children].forEach(marker => { if (!buses.some(bus => String(bus.id) === marker.dataset.stationBus)) marker.remove(); });
    buses.forEach((bus, i) => {
      let marker = [...layer.children].find(item => item.dataset.stationBus === String(bus.id));
      if (!marker) { marker = document.createElement('button'); marker.type = 'button'; marker.className = 'station-map-bus'; marker.dataset.stationBus = String(bus.id); marker.innerHTML = busIcon + `<span>${e(bus.code)}</span>`; layer.append(marker); }
      const position = locateBus(bus, directions), p = point(position.position, current.stops.length);
      marker.style.left = p.x + '%'; marker.style.top = (p.y + (i % 2 ? -5 : 4)) + '%';
      marker.setAttribute('aria-label', 'Pantau bus ' + bus.code); marker.setAttribute('aria-pressed', String(String(bus.id) === busId));
    });
  }
  function renderArrivals(arrivals) {
    $('[data-station-arrivals]').innerHTML = arrivals.slice(0, 4).map(({ bus, position, arrival }) => `<button type="button" class="station-arrival" data-station-bus="${e(bus.id)}" aria-pressed="${String(bus.id) === busId}"><span class="station-arrival-top"><strong class="station-bus-code">${e(bus.code)}</strong><strong class="station-arrival-route">${e(position.route.title)}</strong><small>${e(reportTime(bus))}</small></span><span class="station-arrival-bottom"><span class="${arrival.state === 'arrived' ? 'is-arrived' : ''}">${arrival.state === 'arrived' ? '● Tiba di halte' : '◷ ' + e(occupancy(bus))}</span><strong>${e(arrival.label)}</strong></span></button>`).join('') || '<div class="station-empty"><span>◎</span><h3>Belum ada bus menuju halte ini</h3><p>Pilih halte lain atau tunggu laporan perjalanan berikutnya.</p><button type="button" class="station-text-button" data-station-picker>Pilih halte lain →</button></div>';
  }
  function renderSelection() {
    const bus = selected(), position = locateBus(bus, directions), panel = $('[data-station-selected-bus]');
    if (!position) { panel.innerHTML = ''; panel.hidden = true; return; }
    panel.hidden = false;
    const index = position.route.stops.indexOf(stopName), arrival = stationArrival(bus, index, directions, data.demo);
    panel.innerHTML = `<div class="station-bus-identity"><img src="/images/koridor-${(position.route.kind || position.route.id) === 'bukateja' ? 'bukateja' : 'bulupitu'}.png" alt="Ilustrasi bus Trans Jateng" width="96" height="60"><div><small>ARMADA DIPILIH</small><h3>${e(bus.code)} <span>· ${e(occupancy(bus))}</span></h3></div></div><dl><div><dt>Terakhir dilaporkan</dt><dd>${e(position.lastName)}</dd></div><div><dt>Halte berikutnya</dt><dd>${e(position.nextName)}</dd></div></dl><div class="station-selection-status"><span>${e(arrival.label)}</span><button class="station-text-button" type="button" data-station-show-bus>Lihat posisi →</button></div>`;
  }
  function renderCards(arrivals) {
    const rows = arrivals.slice(0, 3), container = $('[data-station-fleet]');
    const signature = rows.map(row => row.bus.id).join('|') + ':' + stopName;
    if (signature !== cardSignature || !container.children.length) {
      cardSignature = signature;
      container.innerHTML = rows.map(({ bus, position }) => `<article class="station-fleet-card" data-station-card="${e(bus.id)}"><div class="station-card-top"><span class="station-card-code">${e(bus.code)}</span><button type="button" class="station-text-button" data-station-bus="${e(bus.id)}" aria-label="Lihat posisi ${e(bus.code)}">Lihat posisi ↗</button></div><h3>Trans Jateng</h3><p>${e(position.route.title)}</p><div class="station-progress-label"><span>Posisi terkini</span><strong data-card-last></strong></div><div class="station-meter" role="progressbar" aria-label="Progres lintasan ${e(bus.code)}" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="station-card-footer"><span data-card-occupancy></span><strong data-card-eta></strong></div></article>`).join('') || '<div class="station-empty station-empty-wide"><h3>Armada belum tersedia</h3><p>Bus yang masih menuju halte pilihanmu akan muncul di sini.</p></div>';
    }
    rows.forEach(({ bus, position, arrival }) => {
      const card = [...container.children].find(item => item.dataset.stationCard === String(bus.id));
      card.classList.toggle('is-selected', String(bus.id) === busId);
      card.querySelector('[data-card-last]').textContent = position.lastName;
      card.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', Math.round(position.percent));
      card.querySelector('.station-meter i').style.setProperty('--fill', position.percent + '%');
      card.querySelector('[data-card-occupancy]').textContent = occupancy(bus);
      card.querySelector('[data-card-eta]').textContent = arrival.label;
    });
  }
  function renderBooking() {
    const link = $('[data-station-book]');
    if (!link) return;
    const booking = stationBooking(directions, stopName, directionId, destination);
    $('[data-station-book-from]').textContent = stopName || 'Halte belum tersedia';
    $('[data-station-book-to]').textContent = booking?.to || 'Tidak ada tujuan lanjutan';
    $('[data-station-destination]').disabled = !booking;
    link.setAttribute('aria-disabled', String(!booking));
    if (!booking) { link.removeAttribute('href'); return; }
    destination = booking.to;
    const bus = selected(), busArrival = bus && stationArrival(bus, booking.route.stops.indexOf(stopName), directions, data.demo);
    const selectedIsBookable = bus && String(bus.direction) === String(booking.route.id) && ['approaching', 'arrived'].includes(busArrival.state);
    link.href = '/tiket?' + new URLSearchParams({ from: booking.from, to: booking.to, arah: booking.route.id, ...(selectedIsBookable ? { bus: bus.id } : {}), ...(context.category === 'pelajar' ? { kategori: 'pelajar' } : {}) });
  }
  function render() {
    const arrivals = incomingBuses(fleet, stopName, directions, data.demo);
    if (!selected() && arrivals[0]) busId = String(arrivals[0].bus.id);
    document.querySelectorAll('[data-station-name],[data-station-short-name]').forEach(item => item.textContent = stopName || 'Pilih halte');
    $('[data-station-fleet-count]').textContent = fleet.length + ' Armada ' + (data.demo ? 'Contoh' : 'Aktif');
    $('[data-station-next]').textContent = arrivals[0]?.arrival.label || 'Belum tersedia';
    $('[data-station-route-name]').textContent = stationBooking(directions, stopName, directionId)?.route.title || route()?.title || 'Belum tersedia';
    $('[data-station-kind]').textContent = stopName.startsWith('Terminal') ? 'Terminal bus' : 'Titik singgah';
    $('[data-station-maps-link]').href = 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: stopName + ' ' + (stopName.includes('Bukateja') || stopName.includes('Purbalingga') ? 'Purbalingga' : 'Banyumas') });
    document.querySelectorAll('[data-station-report]').forEach(link => link.href = '/lapor?' + new URLSearchParams({ halte: stopName, kategori: link.dataset.stationReport }));
    renderArrivals(arrivals); renderSelection(); renderCards(arrivals); renderDiagram(); renderBooking();
  }
  const dialog = $('#station-stop-dialog'), query = $('[data-station-query]'), options = $('[data-station-options]');
  function renderStopOptions() {
    const booking = stationBooking(directions, stopName, directionId, destination);
    const names = pickerMode === 'destination' ? booking?.destinations || [] : directions.find(item => String(item.id) === listDirection)?.stops || [];
    const rows = names.filter(name => name.toLocaleLowerCase('id').includes(query.value.trim().toLocaleLowerCase('id')));
    $('[data-station-count]').textContent = rows.length + ' halte ditemukan';
    options.innerHTML = rows.length ? '<ul>' + rows.map(name => `<li><button type="button" data-station-option="${e(name)}" aria-pressed="${name === (pickerMode === 'destination' ? destination : stopName)}"><span class="stop-option-icon">◎</span><span><strong>${e(name)}</strong><small>${name === (pickerMode === 'destination' ? destination : stopName) ? 'Pilihan saat ini' : 'Titik singgah koridor'}</small></span></button></li>`).join('') + '</ul>' : '<div class="picker-empty"><strong>Halte belum ditemukan.</strong><p>Coba nama yang lebih singkat.</p></div>';
    document.querySelectorAll('[data-station-list-direction]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.stationListDirection === listDirection)));
  }
  function showPicker(mode) {
    pickerMode = mode; listDirection = directionId; query.value = '';
    $('#station-picker-title').textContent = mode === 'destination' ? 'Pilih halte tujuan' : 'Pilih halte pantauan';
    $('.station-picker-directions').hidden = mode === 'destination'; renderStopOptions(); openDialog(dialog, query);
  }
  query.addEventListener('input', renderStopOptions);
  options.addEventListener('click', event => { const button = event.target.closest('[data-station-option]'); if (!button) return; if (pickerMode === 'destination') { destination = button.dataset.stationOption; renderBooking(); } else chooseStop(button.dataset.stationOption, listDirection); closeDialog(dialog); });
  document.addEventListener('click', event => {
    const picker = event.target.closest('[data-station-picker]'); if (picker) { showPicker('station'); return; }
    if (event.target.closest('[data-station-destination]')) { showPicker('destination'); return; }
    const bus = event.target.closest('[data-station-bus]'); if (bus) { chooseBus(bus.dataset.stationBus, Boolean(bus.closest('.station-fleet-card'))); if (bus.closest('.station-fleet-card')) $('.station-map-panel').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); return; }
    const view = event.target.closest('[data-station-view]'); if (view) setView(view.dataset.stationView);
    if (event.target.closest('[data-station-show-bus]')) { chooseBus(busId, true); $('.station-map-panel').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }
    const direction = event.target.closest('[data-station-direction]'); if (direction) { directionId = direction.dataset.stationDirection; buildDiagram(); renderDiagram(); }
    const list = event.target.closest('[data-station-list-direction]'); if (list) { listDirection = list.dataset.stationListDirection; query.value = ''; renderStopOptions(); }
    const pin = event.target.closest('[data-station-pin]'); if (pin) chooseStop(route().stops[Number(pin.dataset.stationPin)], directionId);
  });
  $('[data-station-simulate]')?.addEventListener('click', event => {
    const button = event.currentTarget;
    if (simulation) { clearInterval(simulation); simulation = undefined; } else simulation = setInterval(() => { if (document.hidden) return; fleet = fleet.map(bus => ({ ...bus, stopPosition: Math.min((locateBus(bus, directions)?.route.stops.length || 1) - 1, Number(bus.stopPosition) + .2) })); render(); }, 4000);
    button.setAttribute('aria-pressed', String(Boolean(simulation))); button.innerHTML = simulation ? '<span aria-hidden="true">Ⅱ</span> Jeda simulasi' : '<span aria-hidden="true">▶</span> Jalankan simulasi';
  });
  async function refresh() {
    if (requestPending || document.hidden) return;
    requestPending = true;
    try {
      const response = await fetch('/status-armada', { headers: { Accept: 'application/json' }, signal: controller.signal });
      if (!response.ok) throw new Error();
      const payload = await response.json();
      if (!Array.isArray(payload.fleet)) throw new Error();
      fleet = payload.fleet; render();
      $('[data-station-update]').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) + ' WIB · berdasarkan laporan supir';
    } catch (error) { if (error.name !== 'AbortError') $('[data-station-update]').textContent = 'Pembaruan tertunda. Menampilkan laporan terakhir; mencoba kembali otomatis.'; }
    finally { requestPending = false; }
  }
  buildDiagram(); render();
  if (selectedBus) setView('route');
  if (!data.demo) { refresh(); poll = setInterval(refresh, 15000); }
  addEventListener('pagehide', () => { clearInterval(simulation); clearInterval(poll); controller.abort(); }, { once: true });
}
