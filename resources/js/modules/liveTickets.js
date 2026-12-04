import { api, context, money, escapeHtml as e } from '../lib/http.js';
import { paymentView } from '../domain/paymentView.js';

export function initLiveTickets() {
  const form = document.querySelector('[data-live-booking]'); if (!form) return;
  const fields = form.elements, status = document.querySelector('[data-order-status]'), panel = document.querySelector('[data-orders]'), submit = document.querySelector('[data-live-submit]');
  let schedules = [], key = crypto.randomUUID(), count = 0, sending = false, historyBusy = false, snapshot = '';
  const options = (select, rows, empty) => select.replaceChildren(...(rows.length ? rows.map(([id,label]) => new Option(label,id)) : [new Option(empty,'')]));
  const set = (selector,value) => { const node = document.querySelector(selector); if (node) node.textContent = value; };
  function message(text) { status.hidden = !text; status.textContent = text; }
  function stops() {
    const route = context.transit.directions.find(row => String(row.id) === fields.route_id.value);
    return route?.stopIds?.map((id,i) => [id,route.stops[i]]) || [];
  }
  function summary() {
    set('[data-live-from]', fields.origin_id.selectedOptions[0]?.text || 'Pilih halte asal');
    set('[data-live-to]', fields.destination_id.selectedOptions[0]?.text || 'Pilih halte tujuan');
    set('[data-live-route]', fields.schedule_id.selectedOptions[0]?.text || 'Jadwal belum tersedia');
    set('[data-live-date]', fields.service_date.value ? new Date(fields.service_date.value+'T12:00:00+07:00').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}) : 'Pilih tanggal');
    set('[data-live-quantity]', (count+1)+' orang');
    set('[data-live-method]', fields.payment_method.value === 'midtrans' ? 'Online · Midtrans' : 'Tunai saat naik');
    const codes = [...form.querySelectorAll('[name="proof"]')].some(input => input.value.trim());
    const fares = context.transit.fares || {}, owner = fares[context.category], general = fares.umum;
    set('[data-live-estimate]', codes ? 'Menunggu validasi kode' : owner == null || (count && general == null) ? 'Belum tersedia' : money(Number(owner)+count*Number(general || 0)));
    submit.disabled = sending || !fields.schedule_id.value || !fields.origin_id.value || !fields.destination_id.value;
  }
  function destinations() {
    const previous=fields.destination_id.value, rows=stops();
    const available=rows.slice(rows.findIndex(([id])=>String(id)===fields.origin_id.value)+1);
    options(fields.destination_id,available,'Tujuan belum tersedia');
    if(available.length) fields.destination_id.value=String(available.find(([id])=>String(id)===previous)?.[0] ?? available.at(-1)[0]);
    summary();
  }
  function origins() {
    options(fields.origin_id,stops().slice(0,-1),'Halte belum tersedia');
    const params = new URLSearchParams(location.search), from = params.get('from');
    const match = stops().find(([id,name]) => name === from || String(id) === params.get('origin_id'));
    if (match && stops().indexOf(match)<stops().length-1) fields.origin_id.value=String(match[0]);
    destinations();
    const to = stops().find(([id,name]) => name === params.get('to') || String(id) === params.get('destination_id'));
    if (to && [...fields.destination_id.options].some(option=>option.value===String(to[0]))) fields.destination_id.value=String(to[0]);
    summary();
  }
  function departures() {
    const date = new Date(fields.service_date.value+'T12:00:00+07:00'), day=Number.isFinite(+date)?date.toLocaleDateString('id-ID',{weekday:'long',timeZone:'Asia/Jakarta'}):'';
    const routeSchedules=schedules.filter(row=>String(row.route_id)===fields.route_id.value);
    const rows=routeSchedules.filter(row=>row.day===day);
    options(fields.schedule_id,rows.map(row=>[row.id,row.departure_time+' WIB · '+row.route_name+' · '+row.vehicle_name]),'Tidak ada jadwal pada tanggal ini');
    const requested = new URLSearchParams(location.search).get('arah'), desired=rows.find(row=>String(row.route_id)===requested); if(desired)fields.schedule_id.value=String(desired.id);
    const days=[...new Set(routeSchedules.map(row=>row.day))];
    set('[data-schedule-note]',rows.length?'Halte mengikuti arah rute yang dipilih.':days.length?'Tidak ada keberangkatan pada tanggal ini. Hari layanan rute ini: '+days.join(', ')+'.':'Rute ini belum memiliki jadwal aktif. Jadwal perlu dilengkapi oleh admin.');
    origins();
  }
  const directions=context.transit.directions || [], params=new URLSearchParams(location.search);
  options(fields.route_id,directions.map(route=>[route.id,route.title]),'Rute belum tersedia');
  const requested=directions.find(route=>String(route.id)===params.get('arah'));
  const matching=directions.find(route=>{
    const from=route.stops.findIndex((name,index)=>name===params.get('from') || String(route.stopIds?.[index])===params.get('origin_id'));
    const to=route.stops.findIndex((name,index)=>name===params.get('to') || String(route.stopIds?.[index])===params.get('destination_id'));
    return from>=0 && to>from;
  });
  if(requested || matching)fields.route_id.value=String((requested || matching).id);
  origins();
  fields.route_id.addEventListener('change',departures);
  function companions(next) {
    count=Math.max(0,Math.min(4,next));
    document.querySelectorAll('[data-live-friend]').forEach((row,index)=>{ row.hidden=index>=count; row.querySelector('[name="friend"]').required=index<count; if(index>=count)row.querySelectorAll('input').forEach(input=>input.value=''); });
    set('[data-live-count]',count); document.querySelector('[data-live-minus]').disabled=count===0; document.querySelector('[data-live-plus]').disabled=count===4;
    document.querySelector('[data-live-no-friends]').hidden=count>0; summary(); key=crypto.randomUUID();
  }
  document.querySelector('[data-live-plus]').addEventListener('click',()=>companions(count+1));
  document.querySelector('[data-live-minus]').addEventListener('click',()=>companions(count-1));
  fields.service_date.addEventListener('change',departures); fields.schedule_id.addEventListener('change',origins); fields.origin_id.addEventListener('change',destinations);
  form.addEventListener('input',()=>{key=crypto.randomUUID();summary();}); form.addEventListener('change',summary);
  async function orders(silent=false) {
    if(historyBusy || sending)return;
    historyBusy=true; const refresh=document.querySelector('[data-orders-refresh]');refresh.disabled=true;
    try {
      const rows=await api('penumpang/pesanan'); if(!Array.isArray(rows))throw new Error('Daftar pesanan belum tersedia.');
      const next=JSON.stringify(rows);if(next===snapshot)return;snapshot=next;
      panel.innerHTML=rows.length?rows.map(order=>{const view=paymentView(order);return '<article class="commerce-order"><div class="commerce-order-top"><div><small>PESANAN #'+e(order.id)+'</small><h3>'+e(order.origin)+' → '+e(order.destination)+'</h3><p>'+e(order.service_date)+' · '+order.tickets.length+' penumpang</p></div><span class="commerce-badge '+view.tone+'">'+e(view.label)+'</span></div><div class="commerce-order-bottom"><strong>'+money(order.total)+'</strong><div class="live-order-actions"><a class="service-button secondary small" href="/pembayaran?order='+encodeURIComponent(order.id)+'">Pembayaran</a><a class="service-button small" href="/struk?order='+encodeURIComponent(order.id)+'">Lihat tiket →</a></div></div></article>';}).join(''):'<div class="commerce-empty"><h3>Perjalananmu dimulai di sini.</h3><p>Pesanan dan status pembayarannya akan muncul setelah kamu memesan tiket.</p></div>';
    } catch(error){ if(!silent) {panel.textContent=error.message; snapshot='';} }
    finally{historyBusy=false;refresh.disabled=false;}
  }
  document.querySelector('[data-orders-refresh]').addEventListener('click',()=>orders());
  form.addEventListener('submit',async event=>{
    event.preventDefault(); if(sending || !form.reportValidity())return; sending=true;summary(); message('Menyimpan pesanan…');
    try {
      const values=new FormData(form), companions=values.getAll('friend').map((name,i)=>({name:name.trim(),code:values.getAll('proof')[i].trim() || null})).filter(friend=>friend.name || friend.code);
      const created=await api('penumpang/pesanan',{method:'POST',body:{request_key:key,schedule_id:fields.schedule_id.value,service_date:fields.service_date.value,origin_id:fields.origin_id.value,destination_id:fields.destination_id.value,payment_method:fields.payment_method.value,companions}});
      location.assign('/pembayaran?order='+encodeURIComponent(created.id));
    }catch(error){message(error.message);sending=false;summary();}
  });
  document.querySelector('[data-proof]').addEventListener('click',async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{set('[data-proof-result]',(await api('penumpang/kode-pendamping',{method:'POST'})).code);}catch(error){set('[data-proof-result]',error.message);}finally{button.disabled=false;}
  });
  api('layanan/jadwal').then(rows=>{schedules=rows;departures();}).catch(error=>{message(error.message);set('[data-schedule-note]','Jadwal belum dapat dimuat. Muat ulang halaman untuk mencoba kembali.');});
  async function loadOrders() {
    if(new URLSearchParams(location.search).get('payment')==='return'){
      try{const rows=await api('penumpang/pesanan');for(const order of rows.filter(o=>o.payment && ['pending','review','initializing','unknown'].includes(o.payment.status)).slice(0,5)) await api('penumpang/pesanan/'+encodeURIComponent(order.id)+'/pembayaran/periksa',{method:'POST'});}
      catch(error){message('Status pembayaran belum dapat diperiksa: '+error.message);}
    }
    orders();
  }
  loadOrders(); summary();
  const timer=setInterval(()=>{if(!document.hidden)orders(true);},15000);
  addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
