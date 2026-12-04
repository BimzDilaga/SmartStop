import { api, context, escapeHtml as e, toast, errorBox } from '../lib/http.js';

export function initAccount() {
  const user=context.user;
  async function feedback() {
    const panel=document.querySelector('[data-feedback-list]');if(!panel||!user||user.role==='admin')return;
    try {const rows=await api('layanan/masukan');panel.innerHTML=rows.length?rows.map(row=>`<article class="account-message"><span class="service-tag">${e(row.status)}</span><h3>${e(row.subject || row.category)}</h3><p>${e(row.message)}</p>${row.response?`<div class="account-response"><strong>Tanggapan operator</strong><p>${e(row.response)}</p></div>`:''}</article>`).join(''):'<p class="service-description">Belum ada masukan yang dikirim.</p>';}catch(error){errorBox(panel,error.message,feedback);}
  }
  async function verification() {
    const panel=document.querySelector('[data-verification-list]');if(!panel||!user||user.role!=='penumpang')return;
    try {const rows=await api('penumpang/verifikasi');panel.innerHTML=rows.length?rows.map(row=>`<article class="account-message"><span class="service-tag">${e(row.status)}</span><h3>${e(row.institution)}</h3><p>${e(row.category)} · ${e(row.student_number)}</p>${row.admin_note?`<p>Catatan admin: ${e(row.admin_note)}</p>`:''}${row.revoke_reason?`<p>Pencabutan: ${e(row.revoke_reason)}</p>`:''}</article>`).join(''):'<p class="service-description">Belum ada pengajuan pendidikan.</p>';}catch(error){errorBox(panel,error.message,verification);}
  }
  document.querySelectorAll('[data-api-form]').forEach(form=>form.addEventListener('submit',async event=>{
    event.preventDefault();const button=form.querySelector('[type="submit"]'),status=form.querySelector('.form-status');if(button.disabled)return;button.disabled=true;status.textContent='Memproses…';
    try {const values=new FormData(form),body=form.hasAttribute('data-multipart')?values:Object.fromEntries(values);const result=await api(form.dataset.apiForm,{method:'POST',body});status.textContent=result?.message || 'Data berhasil dikirim.';toast(status.textContent);if(form.dataset.afterApi==='feedback'){form.reset();await feedback();}else await verification();}catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  }));
  async function inbox() {
    const panel=document.querySelector('[data-inbox-list]');if(!panel)return;
    try {const rows=await api('penumpang/inbox');panel.innerHTML=rows.length?rows.map(row=>`<article class="account-message ${row.read_at?'is-read':''}"><span class="service-tag">${row.read_at?'Dibaca':'Baru'}</span><h2>${e(row.title || 'Informasi SmartStop')}</h2><p>${e(row.message || row.body || '')}</p>${!row.read_at?`<button class="service-text-button" type="button" data-read-message="${e(row.id)}">Tandai dibaca</button>`:''}</article>`).join(''):'<p class="service-description">Belum ada pesan.</p>';}catch(error){errorBox(panel,error.message,inbox);}
  }
  document.querySelector('[data-inbox-list]')?.addEventListener('click',async event=>{const button=event.target.closest('[data-read-message]');if(!button)return;button.disabled=true;try{await api('penumpang/inbox/'+encodeURIComponent(button.dataset.readMessage)+'/dibaca',{method:'PUT'});await inbox();}catch(error){toast(error.message);button.disabled=false;}});
  document.querySelector('[data-inbox-read-all]')?.addEventListener('click',async event=>{event.currentTarget.disabled=true;try{await api('penumpang/inbox/dibaca-semua',{method:'PUT'});await inbox();}catch(error){toast(error.message);}finally{event.target.disabled=false;}});
  let driverSchedules=[],driverTrips=[],tripStops=[];
  async function drivers() {
    const panel=document.querySelector('[data-driver-schedules]');if(!panel)return;
    try {
      [driverSchedules,driverTrips]=await Promise.all([api('sopir/jadwal'),api('sopir/perjalanan')]);
      const active=driverTrips.find(trip=>trip.status==='Berjalan');
      panel.innerHTML=driverSchedules.length?driverSchedules.map(row=>`<article class="account-message"><span class="service-tag">${e(row.trip_status || 'Belum dimulai')}</span><h3>${e(row.route_name)}</h3><p>${e(row.vehicle_name)} · ${e(row.plate_number)}</p><p>${e(row.departure_time)}–${e(row.arrival_time)} WIB</p><button class="service-button" type="button" data-start-trip="${e(row.id)}" ${active||row.trip_status?'disabled':''}>Mulai perjalanan</button></article>`).join(''):'<p class="service-description">Belum ada penugasan aktif untuk hari ini.</p>';
      const target=document.querySelector('[data-driver-active]');
      if(active){const detail=await api('sopir/jadwal/'+encodeURIComponent(active.schedule_id));tripStops=detail.stops || [];const index=tripStops.findIndex(stop=>stop.id===active.last_stop_id);target.innerHTML=`<span class="service-tag">Berjalan</span><h3>${e(active.route_name)}</h3><p class="service-description">Terakhir: <strong>${e(active.last_stop_name || tripStops[index]?.name || 'Awal lintasan')}</strong></p><label>Laporkan tiba di halte<select data-driver-stop>${tripStops.slice(Math.max(0,index+1)).map(stop=>`<option value="${e(stop.id)}">${e(stop.name)}</option>`).join('')}</select></label><button class="service-button ticket-continue" type="button" data-update-stop="${e(active.id)}" ${index>=tripStops.length-1?'disabled':''}>Tiba di halte pilihan</button><button class="service-button secondary ticket-continue" type="button" data-finish-trip="${e(active.id)}" ${index!==tripStops.length-1?'disabled':''}>Selesaikan perjalanan</button><p class="ticket-helper">Penumpang: ${e(active.passengers)} / ${e(active.capacity)}</p><label>Kode tiket <input data-board-code autocomplete="off"></label><button type="button" data-check-ticket="${e(active.id)}">Periksa tiket</button><div data-board-result></div>`;}else target.innerHTML='<p class="service-description">Belum ada perjalanan berjalan. Mulai dari jadwal penugasan.</p>';
      document.querySelector('[data-driver-history]').innerHTML=driverTrips.length?driverTrips.map(row=>`<article class="account-message"><h3>${e(row.route_name)}</h3><p>${e(row.vehicle_name)} · ${e(row.status)} · ${e(row.service_date)}</p></article>`).join(''):'<p class="service-description">Belum ada riwayat.</p>';
    }catch(error){errorBox(panel,error.message,drivers);}
  }
  document.addEventListener('click',async event=>{
    const scan = event.target.closest('[data-check-ticket], [data-confirm-ticket]');
    if (scan) {
      scan.disabled = true;
      const panel = document.querySelector('[data-board-result]');
      const confirm = Boolean(scan.dataset.confirmTicket);
      const trip = scan.dataset.confirmTicket || scan.dataset.checkTicket;
      const code = confirm ? scan.dataset.code : document.querySelector('[data-board-code]').value.trim();
      try {
        const t = await api('sopir/perjalanan/' + encodeURIComponent(trip) + '/tiket', {method:'POST',body:{code, confirm_cash:confirm && scan.dataset.method !== 'midtrans', confirm_boarding:confirm}});
        if (t.status === 'boarded') { toast('Tiket sudah naik dan lunas.'); await drivers(); }
        else panel.innerHTML = '<p>' + e(t.name) + ' · Rp' + e(t.fare) + '</p><button type="button" data-confirm-ticket="' + e(trip) + '" data-code="' + e(code) + '" data-method="' + e(t.payment_method) + '" ' + (t.payment_method === 'midtrans' && t.payment_status !== 'paid' ? 'disabled' : '') + '>' + (t.payment_method === 'midtrans' ? (t.payment_status === 'paid' ? 'Lunas online, konfirmasi naik' : 'Menunggu pembayaran online') : 'Tunai diterima, konfirmasi naik') + '</button>';
      } catch (err) { panel.textContent = err.message; } finally { scan.disabled = false; }
      return;
    }
    const button=event.target.closest('[data-start-trip],[data-update-stop],[data-finish-trip]');if(!button)return;button.disabled=true;
    try {if(button.dataset.startTrip)await api('sopir/perjalanan/mulai',{method:'POST',body:{schedule_id:button.dataset.startTrip}});else if(button.dataset.updateStop)await api('sopir/perjalanan/'+encodeURIComponent(button.dataset.updateStop)+'/halte',{method:'PUT',body:{stop_id:document.querySelector('[data-driver-stop]').value}});else await api('sopir/perjalanan/'+encodeURIComponent(button.dataset.finishTrip)+'/selesai',{method:'PUT'});toast('Status perjalanan berhasil diperbarui.');await drivers();}catch(error){toast(error.message);button.disabled=false;}
  });
  feedback();verification();inbox();drivers();
}
