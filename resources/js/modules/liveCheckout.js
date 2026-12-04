import { api, context, money, escapeHtml as e } from '../lib/http.js';
import { paymentView, ticketView, paymentLabels } from '../domain/paymentView.js';

export function initLiveCheckout() {
  const root=document.querySelector('[data-live-checkout]');if(!root || context.user?.role!=='penumpang')return;
  const content=root.querySelector('[data-checkout-content]'), summary=root.querySelector('[data-checkout-summary]'), status=root.querySelector('[data-checkout-status]');
  const id=new URLSearchParams(location.search).get('order'), receipt=root.dataset.liveCheckout==='struk';
  let order, pending=false, loading=false, signature='';
  const notice=(text,kind='error')=>{status.textContent=text;status.hidden=!text;status.dataset.kind=kind;};
  const displayDate=value=>{const date=new Date(value+'T12:00:00+07:00');return Number.isFinite(+date)?date.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}):value;};
  function render() {
    const view=paymentView(order), linkId=encodeURIComponent(order.id);
    const instructions = view.refund || view.terminal
      ? ['Periksa status setiap tiket di halaman struk.','Hubungi operator jika pembayaran membutuhkan tindak lanjut.']
      : view.state === 'paid'
        ? ['Buka struk dan periksa rute serta tanggal perjalanan.','Tunjukkan kode masing-masing penumpang kepada supir saat naik.']
        : view.online
          ? view.canPay
            ? ['Buka halaman pembayaran Midtrans melalui tombol di bawah.','Pilih metode dan ikuti instruksi pembayaran di sana.','Kembali dan periksa status. Tiket online dapat digunakan setelah lunas.']
            : ['Periksa status pembayaran untuk melihat hasil terbaru.','Hindari membayar ulang sebelum hasil pembayaran sebelumnya dipastikan.']
          : ['Siapkan uang tunai sesuai tarif pada tiket.','Tunjukkan kode tiket kepada supir saat naik di halte asal.','Supir memeriksa tiket dan mengonfirmasi uang diterima.'];
    root.dataset.paymentState=view.state;
    summary.innerHTML='<div class="ticket-route-summary"><div><span class="ticket-stop-dot"></span><strong>'+e(order.origin)+'</strong></div><p>Jadwal '+e(order.schedule_id)+'</p><div><span class="ticket-stop-dot destination"></span><strong>'+e(order.destination)+'</strong></div><div class="ticket-date-line">'+e(displayDate(order.service_date))+'</div></div><dl class="ticket-costs">'+order.tickets.map(t=>'<div><dt>'+e(t.name)+'<small>'+e(t.category)+'</small></dt><dd>'+money(t.fare)+'</dd></div>').join('')+'</dl><div class="ticket-total"><div><strong>TOTAL PESANAN</strong><span>'+order.tickets.length+' penumpang</span></div><strong>'+money(order.total)+'</strong></div><p class="commerce-small">Total pembayaran sesuai pesanan.</p>';
    if(receipt) {
      content.innerHTML='<div class="commerce-status '+view.tone+'"><span class="commerce-status-icon">'+(view.state==='paid'&&!view.refund?'✓':'⌁')+'</span><div><small>PESANAN #'+e(order.id)+'</small><h2>'+e(view.label)+'</h2><p>'+e(view.description)+'</p></div></div><div class="commerce-receipt-heading"><div><h2>Tiket perjalanan</h2><p>Satu kode untuk setiap penumpang.</p></div><button type="button" class="service-button secondary small" data-receipt-print>Cetak / simpan PDF</button></div><div class="commerce-tickets">'+order.tickets.map((t,index)=>{
        const state=ticketView(t,order);
        return '<article class="commerce-digital-ticket"><div class="commerce-ticket-heading"><span class="commerce-ticket-number">'+String(index+1).padStart(2,'0')+'</span><div><h3>'+e(t.name)+'</h3><p>'+e(t.category)+' · '+money(t.fare)+'</p></div><span class="commerce-badge '+state.tone+'">'+e(state.label)+'</span></div><div class="commerce-ticket-route"><div><small>ASAL</small><strong>'+e(order.origin)+'</strong></div><span>→</span><div><small>TUJUAN</small><strong>'+e(order.destination)+'</strong></div></div><div class="commerce-code"><div><small>KODE TIKET · TUNJUKKAN KE SUPIR</small><code>'+e(t.code)+'</code></div><button type="button" data-copy-ticket="'+e(t.code)+'">Salin</button></div><div class="commerce-ticket-foot"><span>'+e(displayDate(order.service_date))+'</span><span>'+e(t.payment_method==='cash'&&t.payment_status==='pending'?'Bayar tunai saat naik':paymentLabels[t.payment_status]||'Status belum tersedia')+'</span></div></article>';
      }).join('')+'</div><div class="commerce-next"><a class="service-button secondary" href="/pembayaran?order='+linkId+'">Lihat pembayaran</a><a class="service-button" href="/peta-halte">Pantau bus →</a></div>';
    } else {
      content.innerHTML='<div class="commerce-status '+view.tone+'"><span class="commerce-status-icon">'+(view.state==='paid'&&!view.refund?'✓':view.online?'↗':'Rp')+'</span><div><small>'+(view.online?'PEMBAYARAN ONLINE':'PEMBAYARAN TUNAI')+' · PESANAN #'+e(order.id)+'</small><h2>'+e(view.label)+'</h2><p>'+e(view.description)+'</p></div></div><div class="commerce-payment-detail"><div><span>Metode pembayaran</span><strong>'+(view.online?'Midtrans':'Tunai kepada supir')+'</strong></div><div><span>Jumlah penumpang</span><strong>'+order.tickets.length+' orang</strong></div><div><span>Total pembayaran</span><strong>'+money(order.total)+'</strong></div></div><ol class="commerce-instructions">'+instructions.map(text=>'<li>'+e(text)+'</li>').join('')+'</ol><div class="commerce-next">'+(view.canPay?'<button class="service-button" type="button" data-checkout-pay>Bayar melalui Midtrans ↗</button>':'')+(view.canCheck?'<button class="service-button secondary" type="button" data-checkout-refresh>Periksa pembayaran</button>':'')+'<a class="service-button '+(view.canPay?'secondary':'')+'" href="/struk?order='+linkId+'">Lihat tiket →</a></div><p class="commerce-small">Pembayaran dinyatakan lunas setelah dikonfirmasi. Periksa status sebelum berangkat.</p>';
    }
  }
  async function load(silent=false) {
    if(loading || pending)return;loading=true;
    try {
      const rows=await api('penumpang/pesanan');const found=rows.find(item=>String(item.id)===id);
      if(!found) { content.innerHTML='<div class="commerce-empty"><h2>Pesanan tidak ditemukan</h2><p>Pilih pesanan milik akunmu pada halaman tiket.</p><a class="service-button" href="/tiket">Buka tiket saya</a></div>'; summary.innerHTML='';order=null;signature='';return; }
      order=found; const next=JSON.stringify(order); if(next!==signature){signature=next;render();} if(!silent)notice('');
    }catch(error){if(!silent){notice(error.message);if(!order)content.innerHTML='<div class="commerce-empty"><h2>Pesanan belum dapat dimuat</h2><p>Coba perbarui status untuk memuat kembali pesananmu.</p></div>';}}
    finally{loading=false;}
  }
  root.addEventListener('click',async event=>{
    const copy=event.target.closest('[data-copy-ticket]');if(copy){try{await navigator.clipboard.writeText(copy.dataset.copyTicket);copy.textContent='Tersalin ✓';}catch{notice('Salin kode yang tertulis pada tiket secara manual.');}return;}
    if(event.target.closest('[data-receipt-print]')){window.print();return;}
    if(event.target.closest('[data-checkout-reload]')){await load();return;}
    const button=event.target.closest('[data-checkout-pay],[data-checkout-refresh]');if(!button||!order||pending)return;
    pending=true;button.disabled=true;notice('Memeriksa status pembayaran…','pending');
    try{
      const paying=button.hasAttribute('data-checkout-pay');
      const result=await api('penumpang/pesanan/'+encodeURIComponent(order.id)+(paying?'/bayar':'/pembayaran/periksa'),{method:'POST'});
      if(paying&&result.redirect_url&&['pending','initializing'].includes(result.status)){location.assign(result.redirect_url);return;}
      pending=false;await load();notice('Status pembayaran telah diperbarui.','success');
    }catch(error){notice(error.message);}finally{pending=false;button.disabled=false;}
  });
  if(!id){content.innerHTML='<div class="commerce-empty"><h2>Belum ada pesanan dipilih</h2><p>Buka pesananmu dari halaman tiket.</p><a class="service-button" href="/tiket">Lihat pesanan</a></div>';return;}
  load();
  const timer=setInterval(()=>{if(!document.hidden)load(true);},15000);
  addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
