import { api, context, money, escapeHtml as e } from '../lib/http.js';

export function initLiveTickets() {
  const form = document.querySelector('[data-live-booking]');
  if (!form) return;
  const fields = form.elements;
  const status = document.querySelector('[data-order-status]');
  const panel = document.querySelector('[data-orders]');
  let schedules = [];
  let key = crypto.randomUUID();
  const state = { reserved:'Dipesan', boarded:'Sudah naik', completed:'Sudah turun', expired:'Terlewat' };
  const payment = { pending:'Menunggu pembayaran', paid:'Lunas', void:'Batal', expired:'Kedaluwarsa', failed:'Gagal', cancelled:'Dibatalkan', refunded:'Dikembalikan', review:'Menunggu pemeriksaan', initializing:'Sedang dibuat', unknown:'Perlu pemeriksaan status', created:'Belum dibayar' };
  const options = (select, rows) => select.replaceChildren(...rows.map(([id, label]) => new Option(label, id)));
  function stops() {
    const schedule = schedules.find(row => row.id === fields.schedule_id.value);
    const route = context.transit.directions.find(row => row.id === schedule?.route_id);
    return route?.stopIds.map((id, i) => [id, route.stops[i]]) || [];
  }
  function destinations() {
    const rows = stops();
    options(fields.destination_id, rows.slice(rows.findIndex(([id]) => id === fields.origin_id.value) + 1));
  }
  function origins() {
    options(fields.origin_id, stops().slice(0, -1));
    destinations();
  }
  function departures() {
    const date = new Date(fields.service_date.value + 'T12:00:00+07:00');
    const day = Number.isFinite(+date) ? date.toLocaleDateString('id-ID', { weekday:'long', timeZone:'Asia/Jakarta' }) : '';
    options(fields.schedule_id, schedules.filter(row => row.day === day).map(row =>
      [row.id, row.departure_time + ' WIB · ' + row.route_name + ' · ' + row.vehicle_name]));
    origins();
  }
  function paymentActions(order) {
    if (!order.tickets.some(t => t.payment_method === 'midtrans')) return '';
    const p = order.payment;
    if (p?.needs_refund) return '<p role="status">Pembayaran diterima setelah tiket terlewat. Hubungi operator untuk pengembalian dana.</p>';
    if (p?.status === 'paid') return '<p>Lunas melalui Midtrans.</p>';
    if (['expired','failed','cancelled','refunded'].includes(p?.status)) return '<p>Status pembayaran: ' + e(payment[p.status]) + '.</p>';
    if (!order.tickets.every(t => t.status === 'reserved')) return '';
    return '<button type="button" data-pay-order="' + e(order.id) + '">Bayar melalui Midtrans</button>' +
      (p ? ' <button type="button" data-refresh-payment="' + e(order.id) + '">Periksa pembayaran</button>' : '');
  }
  panel.addEventListener('click', async event => {
    const button = event.target.closest('[data-pay-order],[data-refresh-payment]');
    if (!button) return;
    button.disabled = true;
    try {
      const id = button.dataset.payOrder || button.dataset.refreshPayment;
      const path = button.dataset.payOrder ? '/bayar' : '/pembayaran/periksa';
      const result = await api('penumpang/pesanan/' + encodeURIComponent(id) + path, {method:'POST'});
      if (button.dataset.payOrder && result.redirect_url && ['pending','initializing'].includes(result.status)) {
        location.assign(result.redirect_url);
        return;
      }
      status.textContent = result.status === 'paid' ? 'Pembayaran sudah lunas.' : 'Status pembayaran: ' + (payment[result.status] || result.status);
      await orders();
    } catch (err) { status.textContent = err.message; } finally { button.disabled = false; }
  });
  async function orders() {
    const rows = await api('penumpang/pesanan');
    panel.innerHTML = rows.map(order => '<article><h3>' + e(order.origin) + ' → ' + e(order.destination) +
      '</h3><p>' + e(order.service_date) + ' · ' + e(order.schedule_id) + ' · ' + money(order.total) + '</p>' +
      order.tickets.map(t => '<p><strong>' + e(t.name) + '</strong> · ' + e(t.category) + ' · ' + money(t.fare) +
        ' · ' + e(state[t.status]) + ' · ' + e(t.payment_method === 'cash' && t.payment_status === 'pending' ? 'Bayar tunai saat naik' : payment[t.payment_status]) + '<br>Kode tiket <code>' + e(t.code) + '</code></p>').join('') +
      paymentActions(order) + '</article>').join('') || 'Belum ada pesanan.';
  }
  api('layanan/jadwal').then(rows => { schedules = rows; departures(); }).catch(err => status.textContent = err.message);
  async function loadOrders() {
    if (new URLSearchParams(location.search).get('payment') === 'return') {
      const rows = await api('penumpang/pesanan');
      for (const order of rows.filter(o => o.payment && ['pending','review','initializing','unknown'].includes(o.payment.status)).slice(0, 5)) {
        await api('penumpang/pesanan/' + order.id + '/pembayaran/periksa', {method:'POST'});
      }
    }
    await orders();
  }
  loadOrders().catch(err => panel.textContent = err.message);
  fields.service_date.addEventListener('change', departures);
  fields.schedule_id.addEventListener('change', origins);
  fields.origin_id.addEventListener('change', destinations);
  form.addEventListener('input', () => { key = crypto.randomUUID(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const values = new FormData(form);
      const companions = values.getAll('friend').map((name, i) => ({ name:name.trim(), code:values.getAll('proof')[i].trim() || null })).filter(friend => friend.name || friend.code);
      await api('penumpang/pesanan', { method:'POST', body:{ request_key:key, schedule_id:fields.schedule_id.value, service_date:fields.service_date.value,
        origin_id:fields.origin_id.value, destination_id:fields.destination_id.value, payment_method:fields.payment_method.value, companions } });
      key = crypto.randomUUID();
      status.textContent = 'Tiket tersimpan. Selesaikan pembayaran sesuai metode yang dipilih.';
      await orders();
    } catch (err) { status.textContent = err.message; } finally { button.disabled = false; }
  });
  document.querySelector('[data-proof]').addEventListener('click', async () => {
    const result = document.querySelector('[data-proof-result]');
    try { result.textContent = (await api('penumpang/kode-pendamping', {method:'POST'})).code; }
    catch (err) { result.textContent = err.message; }
  });
}
