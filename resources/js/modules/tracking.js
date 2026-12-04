import { context, escapeHtml as e, errorBox } from '../lib/http.js';
import { openDialog, closeDialog } from './site.js';

const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="3" width="14" height="16" rx="3"/><path d="M5 12h14M8 19v2m8-2v2M8 16h.01M16 16h.01"/></svg>';
export function initTracking() {
  if (document.body.dataset.page === 'peta') return;
  const data=context.transit;if(!data)return;
  const routes=data.directions || [];let fleet=data.fleet || [];
  const params=new URLSearchParams(location.search);
  let busId=params.get('bus') || (fleet.some(bus=>bus.id==='4')?'4':fleet[0]?.id);
  let directionId=params.get('arah') || fleet.find(bus=>bus.id===busId)?.direction || routes[0]?.id;
  if(!routes.some(route=>route.id===directionId))directionId=routes[0]?.id;
  let selected=routes.find(route=>route.id===directionId)?.stops.indexOf(params.get('halte')) ?? 0;
  if(selected<0)selected=0;
  let running=false,timer,zoom=1,filter='semua',inspect=null;
  const isMap=document.body.dataset.page==='peta';
  const routeFor=bus=>routes.find(route=>route.id===bus?.direction);
  const activeBus=()=>fleet.find(bus=>bus.id===busId && (!isMap || bus.direction===directionId)) || fleet.find(bus=>!isMap || bus.direction===directionId);
  const route=()=>routes.find(item=>item.id===directionId);
  const photo=bus=>'/images/koridor-'+((routeFor(bus)?.kind || bus.direction)==='bukateja'?'bukateja':'bulupitu')+'.png';
  function locationOf(bus) {
    const current=routeFor(bus);if(!current?.stops.length)return null;
    const position=Math.max(0,Math.min(current.stops.length-1,Number(bus.stopPosition)||0)),last=Math.floor(position),next=Math.min(last+1,current.stops.length-1);
    return {route:current,position,last,next,lastName:current.stops[last],nextName:current.stops[next],percent:current.stops.length>1?position/(current.stops.length-1)*100:0};
  }
  function eta(bus,index) {
    if(!bus)return 'Belum ada armada';const pos=locationOf(bus);if(!pos)return 'Belum tersedia';
    if(index<pos.position-.15)return 'Sudah melewati halte';
    if(bus.source==='api')return index===pos.last&&bus.movement==='at_stop'?'Tiba di halte':'Estimasi belum tersedia';
    const distance=index-pos.position;return distance<=.15?'Tiba di halte':'± '+Math.max(1,Math.ceil(distance*1.8))+' menit';
  }
  const passengerLabel=bus=>Number.isInteger(bus.passengers)?`${bus.passengers}/${bus.capacity} penumpang`:'Jumlah penumpang belum tersedia';
  function chooseBus(id) {const bus=fleet.find(item=>item.id===id);if(!bus)return;busId=id;if(isMap && bus.direction!==directionId){directionId=bus.direction;selected=0;buildMap();}render();}
  function summary(bus,index) {
    const pos=bus&&locationOf(bus);if(!pos)return '<div class="service-empty"><h3>Belum ada laporan armada.</h3><p>Status bus tampil setelah laporan perjalanan tersedia.</p></div>';
    return `<div class="bus-status-card"><div class="bus-status-identity"><img src="${photo(bus)}" width="124" height="80" alt="Ilustrasi bus Trans Jateng"><div><p class="tracking-eyebrow">ARMADA DIPANTAU · ${data.demo?'SIMULASI':'LAPORAN SUPIR'}</p><h3>Bus ${e(bus.number || bus.id)} <span>${e(bus.code)}</span></h3><p>${e(pos.route.title)}</p></div><span class="tracking-status">${pos.next===pos.last?'Tiba di terminal':bus.movement==='at_stop'?'Tiba di halte':'Dalam perjalanan'}</span></div><div class="bus-location-copy"><span>Terakhir dilaporkan di</span><strong>${e(pos.lastName)}</strong><span>Berikutnya</span><strong>${e(pos.nextName)}</strong>${bus.reportedAt?`<span>Waktu laporan</span><strong>${e(new Date(bus.reportedAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))} WIB</strong>`:''}</div><div class="bus-status-metrics"><div><span>Penumpang</span><strong>${Number.isInteger(bus.passengers)?bus.passengers:'—'}<small> / ${e(bus.capacity || '—')} orang</small></strong></div><div><span>${index==null?'Ke halte berikutnya':'Tiba di halte pilihan'}</span><strong>${e(eta(bus,index ?? pos.next))}</strong></div><div><span>Progres lintasan</span><strong>${Math.round(pos.percent)}<small>%</small></strong></div></div></div>`;
  }
  function renderBoard() {
    const board=document.querySelector('[data-fleet-board]');if(!board)return;
    const featured=['4','8','11','2'].map(id=>fleet.find(bus=>bus.id===id)).filter(Boolean);
    const rows=[...featured,...fleet.filter(bus=>!featured.includes(bus))].filter(bus=>filter==='semua'||bus.direction===filter).slice(0,4);
    board.innerHTML=rows.length?rows.map(bus=>{const pos=locationOf(bus);if(!pos)return '';return `<article class="departure-row"><span class="bus-code">${e(bus.code)}</span><div class="departure-destination"><h3>${e(pos.route.title)}</h3><p>Terakhir: ${e(pos.lastName)} · ${e(passengerLabel(bus))}</p><a class="board-map-link" href="/peta-halte?bus=${encodeURIComponent(bus.id)}&arah=${encodeURIComponent(bus.direction)}">Lihat posisi bus</a></div><div class="departure-estimate"><strong>${e(eta(bus,pos.next))}</strong><p>${e(pos.nextName)}</p></div></article>`;}).join(''):'<p class="board-footnote">Belum ada laporan armada pada arah ini.</p>';
  }
  function buildHomeSchematics() {
    const container=document.querySelector('[data-home-schematics]');if(!container)return;
    container.innerHTML=routes.map(current=>`<article class="schematic-card ${e(current.kind || current.id)}" data-route="${e(current.id)}"><div class="schematic-labels"><h3>${e(current.heading || current.title)}</h3><span>${current.stops.length} titik singgah</span></div><div class="route-progress-summary"><div><small data-route-bus>Lintasan</small><strong data-route-last>${e(current.title)}</strong><small data-route-next></small></div><div><strong data-route-percent>—</strong><button class="tracking-map-link secondary" type="button" data-choose-direction="${e(current.id)}">Pilih bus arah ini</button></div></div><div class="timeline-viewport" tabindex="0" role="region" aria-label="Skema horizontal ${e(current.title)}"><div class="timeline-route" style="--stop-count:${current.stops.length}"><div class="route-progress-track" data-progress-track><span class="route-progress-fill" style="width:0%"></span></div><div class="timeline-bus-track"><span class="timeline-bus-marker" data-moving-bus style="left:0%">${icon}<span></span></span></div><ol class="stop-timeline">${current.stops.map((name,index)=>`<li data-stop-index="${index}"><button type="button" data-inspect-stop="${e(name)}" data-route-id="${e(current.id)}" aria-pressed="false"><span>${index}</span><strong>${e(name)}</strong></button>${index===0?'<small>Awal keberangkatan</small>':''}</li>`).join('')}</ol></div></div><p class="timeline-help">Ikon bus mengikuti ${data.demo?'data simulasi':'laporan supir'}. Pilih halte untuk melihat detail.</p><div class="schematic-stop-detail" data-inspect-detail hidden></div><div class="complete-stops"><h4>Daftar utuh ${current.stops.length} halte</h4><ol class="stop-grid">${current.stops.map((name,index)=>`<li><button type="button" data-inspect-stop="${e(name)}" data-route-id="${e(current.id)}" aria-pressed="false"><span class="${index===0||index===current.stops.length-1?'terminal-node':''}">${index}</span><span>${e(name)}</span></button></li>`).join('')}</ol></div></article>`).join('');
    container.addEventListener('click',event=>{
      const directionButton=event.target.closest('[data-choose-direction]');if(directionButton){const bus=fleet.find(bus=>bus.direction===directionButton.dataset.chooseDirection);if(bus)chooseBus(bus.id);return;}
      const stop=event.target.closest('[data-inspect-stop]');if(stop){inspect={route:stop.dataset.routeId,name:stop.dataset.inspectStop};renderHomeSchematics();}
    });
  }
  function renderHomeSchematics() {
    const bus=activeBus();
    document.querySelectorAll('[data-route]').forEach(article=>{
      const match=bus?.direction===article.dataset.route, pos=match?locationOf(bus):null;
      const bar=article.querySelector('[data-progress-track]'),fill=bar.firstElementChild,marker=article.querySelector('[data-moving-bus]');
      article.querySelector('[data-route-bus]').textContent=match?'Terakhir dilaporkan · '+bus.code:'Lintasan arah lainnya';article.querySelector('[data-route-last]').textContent=pos?.lastName || routes.find(r=>r.id===article.dataset.route).title;
      article.querySelector('[data-route-next]').textContent=pos?'Menuju '+pos.nextName:'';article.querySelector('[data-route-percent]').textContent=pos?Math.round(pos.percent)+'%':'—';
      const choose=article.querySelector('[data-choose-direction]');choose.hidden=match;choose.disabled=!fleet.some(bus=>bus.direction===article.dataset.route);
      marker.hidden=!match;marker.style.left=(pos?.percent || 0)+'%';marker.querySelector('span').textContent=bus?.code || '';fill.style.width=(pos?.percent || 0)+'%';
      if(pos){bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Progres '+bus.code);bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',Math.round(pos.percent));}else{bar.removeAttribute('role');bar.removeAttribute('aria-valuenow');}
      article.querySelectorAll('[data-stop-index]').forEach(node=>{const index=Number(node.dataset.stopIndex);node.dataset.state=!pos?'upcoming':index<pos.last?'complete':index===pos.last?'current':'upcoming';});
      article.querySelectorAll('[data-inspect-stop]').forEach(button=>button.setAttribute('aria-pressed',String(inspect?.route===article.dataset.route&&inspect.name===button.dataset.inspectStop)));
      const detail=article.querySelector('[data-inspect-detail]');detail.hidden=inspect?.route!==article.dataset.route;
      if(!detail.hidden)detail.innerHTML=`<div><small>Halte dipilih</small><strong>${e(inspect.name)}</strong></div><a class="tracking-map-link secondary" href="/peta-halte?arah=${encodeURIComponent(inspect.route)}&halte=${encodeURIComponent(inspect.name)}">Pantau bus di halte ini</a>`;
    });
  }
  function point(index,count) {const t=count>1?index/(count-1):0;return {x:12+t*76,y:78-t*58+Math.sin(t*Math.PI*2)*6};}
  function buildMap() {
    const current=route(),drawing=document.querySelector('[data-map-drawing]');if(!drawing || !current)return;
    const points=current.stops.map((name,index)=>({...point(index,current.stops.length),name,index}));
    drawing.innerHTML=`<svg class="map-art" viewBox="0 0 1000 640" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="map-grid" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M54 0H0V54" fill="none" stroke="#dce9ed"/></pattern></defs><rect width="1000" height="640" fill="#eff5f5"/><rect width="1000" height="640" fill="url(#map-grid)"/><path d="M410-30c-10 120 220 108 164 256S360 407 422 670" stroke="#d1eaf0" stroke-width="34" fill="none"/><path d="M-20 530H260L385 405H700L1020 165M-20 165H295L400 285H1020M260-20V180L350 320V660M760-20V340L930 520V660" fill="none" stroke="white" stroke-width="13"/><polyline points="${points.map(p=>p.x*10+','+p.y*6.4).join(' ')}" fill="none" stroke="white" stroke-width="14"/><polyline class="map-route-line" pathLength="1" points="${points.map(p=>p.x*10+','+p.y*6.4).join(' ')}" fill="none" stroke="#0495c3" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>${points.map(p=>`<circle data-map-point="${p.index}" cx="${p.x*10}" cy="${p.y*6.4}" r="4" fill="white" stroke="#0285af" stroke-width="2"/>`).join('')}</svg><span class="map-region region-purwokerto">Purwokerto</span><span class="map-region region-purbalingga">Purbalingga</span><div data-map-pins></div><div data-map-buses></div>`;
    const pins=drawing.querySelector('[data-map-pins]');
    pins.innerHTML=points.filter(p=>p.index===0 || p.index===current.stops.length-1 || p.index%Math.max(1,Math.floor(current.stops.length/5))===0).map(p=>`<button class="map-pin ${p.x>80?'label-left':''}" style="left:${p.x}%;top:${p.y}%;--map-zoom:${zoom}" type="button" data-map-pin="${p.index}" aria-label="Pilih halte ${e(p.name)}"><span class="map-pin-dot">◎</span><span class="map-pin-label">${e(p.name)}</span></button>`).join('');
    pins.onclick=event=>{const button=event.target.closest('[data-map-pin]');if(button){selected=Number(button.dataset.mapPin);renderMap();}};
    const buses=drawing.querySelector('[data-map-buses]');buses.onclick=event=>{const button=event.target.closest('[data-map-bus]');if(button)chooseBus(button.dataset.mapBus);};
    renderMap();
  }
  function renderMap() {
    if(!isMap)return;const current=route();if(!current){errorBox(document.querySelector('[data-map-stop-list]'),'Data rute belum tersedia.');return;}
    const query=document.querySelector('[data-map-query]').value.trim().toLocaleLowerCase('id'),rows=current.stops.map((name,index)=>({name,index})).filter(item=>item.name.toLocaleLowerCase('id').includes(query));
    document.querySelector('[data-map-stop-list]').innerHTML=rows.map(item=>`<li><button type="button" data-stop-choice="${item.index}" class="${item.index===selected?'is-selected':''}" aria-pressed="${item.index===selected}"><span class="explorer-stop-index">${String(item.index+1).padStart(2,'0')}</span><span>${e(item.name)}${item.index===0?'<small>Awal lintasan</small>':''}</span>${item.index===selected?'<span class="stop-selected-check">✓</span>':''}</button></li>`).join('') || '<li class="picker-empty">Halte belum ditemukan.</li>';
    document.querySelector('[data-map-count]').textContent=rows.length+' halte';
    document.querySelector('[data-map-selected-stop]').textContent=current.stops[selected] || 'Pilih halte';document.querySelector('[data-map-direction-label]').textContent=current.title;document.querySelector('[data-map-route-title]').textContent=current.title;
    const inDirection=fleet.filter(bus=>bus.direction===current.id);document.querySelector('[data-map-description]').textContent=current.stops.length+' halte · '+inDirection.length+' armada';
    document.querySelectorAll('[data-map-direction]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mapDirection===current.id)));
    const drawing=document.querySelector('[data-map-drawing]');drawing.style.transform=`scale(${zoom})`;drawing.querySelectorAll('[data-map-point]').forEach(circle=>circle.setAttribute('r',Number(circle.dataset.mapPoint)===selected?8:4));
    drawing.querySelectorAll('[data-map-pin]').forEach(button=>{button.classList.toggle('is-selected',Number(button.dataset.mapPin)===selected);button.style.setProperty('--map-zoom',zoom);});
    const layer=drawing.querySelector('[data-map-buses]');
    layer.querySelectorAll('[data-map-bus]').forEach(button=>{if(!inDirection.some(bus=>bus.id===button.dataset.mapBus))button.remove();});
    inDirection.forEach(bus=>{const pos=locationOf(bus),p=point(pos.position,current.stops.length);let button=[...layer.children].find(button=>button.dataset.mapBus===bus.id);if(!button){button=document.createElement('button');button.type='button';button.className='map-bus-marker';button.dataset.mapBus=bus.id;button.innerHTML=icon+`<strong>${e(bus.number || bus.id)}</strong><span>${e(bus.code)}</span>`;layer.append(button);}button.style.left=p.x+'%';button.style.top=p.y+'%';button.style.setProperty('--map-zoom',zoom);button.classList.toggle('is-active',activeBus()?.id===bus.id);button.setAttribute('aria-label','Pantau bus '+bus.code);button.setAttribute('aria-pressed',String(activeBus()?.id===bus.id));});
    document.querySelector('[data-map-fleet-list]').innerHTML=inDirection.length?inDirection.map(bus=>{const pos=locationOf(bus);return `<button type="button" class="fleet-option ${activeBus()?.id===bus.id?'is-selected':''}" data-fleet-choice="${e(bus.id)}" aria-pressed="${activeBus()?.id===bus.id}"><span class="fleet-option-icon">${icon}<strong>${e(bus.code)}</strong></span><span class="fleet-option-info"><strong>${e(pos.route.title)}</strong><span>Terakhir: ${e(pos.lastName)}</span><span>${e(passengerLabel(bus))}</span>${Number.isInteger(bus.passengers)?`<span class="fleet-capacity-track"><i style="width:${Math.min(100,bus.passengers/bus.capacity*100)}%"></i></span>`:''}</span><span class="fleet-option-eta">${e(eta(bus,selected))}<small>${activeBus()?.id===bus.id?'Dipilih':'Pilih bus'}</small></span></button>`;}).join(''):'<p class="service-description">Belum ada laporan armada pada arah ini.</p>';
    const from=current.stops[selected],to=current.stops.at(-1);
    document.querySelectorAll('[data-map-book-link]').forEach(link=>{const terminal=selected>=current.stops.length-1;link.dataset.bookingLabel ||= link.textContent;link.textContent=terminal?'Halte akhir · pilih halte naik lain':link.dataset.bookingLabel;link.setAttribute('aria-disabled',String(terminal));if(terminal)link.removeAttribute('href');else link.href='/tiket?'+new URLSearchParams({from:from || '',to:to || '',bus:activeBus()?.id || '',arah:current.id});link.setAttribute('aria-label',terminal?'Halte akhir lintasan':'Pesan tiket dari '+from);});
  }
  function render() {
    const bus=activeBus();if(bus)busId=bus.id;
    renderBoard();renderHomeSchematics();renderMap();
    document.querySelectorAll('[data-bus-summary]').forEach(element=>element.innerHTML=summary(bus,isMap?selected:undefined));
    document.querySelectorAll('[data-selected-bus-label]').forEach(element=>element.textContent=bus?'Bus '+(bus.number || bus.id):'Belum ada armada');
    document.querySelectorAll('[data-monitor-link]').forEach(link=>link.href=bus?'/peta-halte?bus='+encodeURIComponent(bus.id)+'&arah='+encodeURIComponent(bus.direction):'/peta-halte');
  }
  document.querySelector('[data-fleet-filter]')?.addEventListener('change',event=>{filter=event.target.value;renderBoard();});
  document.querySelectorAll('[data-simulation]').forEach(button=>button.addEventListener('click',()=>{if(!data.demo)return;running=!running;document.querySelectorAll('[data-simulation]').forEach(button=>{button.textContent=running?'Jeda simulasi':'Jalankan simulasi';button.setAttribute('aria-pressed',String(running));});clearInterval(timer);if(running)timer=setInterval(()=>{if(document.hidden)return;fleet=fleet.map(bus=>({...bus,stopPosition:Math.min((routeFor(bus)?.stops.length || 1)-1,bus.stopPosition+.2)}));render();},4000);}));
  document.querySelector('[data-map-query]')?.addEventListener('input',renderMap);
  document.querySelector('[data-map-stop-list]')?.addEventListener('click',event=>{const button=event.target.closest('[data-stop-choice]');if(button){selected=Number(button.dataset.stopChoice);render();}});
  document.querySelector('[data-map-fleet-list]')?.addEventListener('click',event=>{const button=event.target.closest('[data-fleet-choice]');if(button)chooseBus(button.dataset.fleetChoice);});
  document.querySelectorAll('[data-map-direction]').forEach(button=>button.addEventListener('click',()=>{directionId=button.dataset.mapDirection;selected=0;zoom=1;const bus=fleet.find(bus=>bus.direction===directionId);busId=bus?.id;document.querySelector('[data-map-query]').value='';buildMap();render();}));
  document.querySelectorAll('[data-map-zoom]').forEach(button=>button.addEventListener('click',()=>{zoom=button.dataset.mapZoom==='reset'?1:Math.max(1,Math.min(1.8,zoom+(button.dataset.mapZoom === 'plus' ? .2 : -.2)));renderMap();}));
  document.querySelectorAll('[data-open-buses]').forEach(button=>button.addEventListener('click',()=>{
    const dialog=document.getElementById('select-dialog'),query=document.getElementById('picker-query'),list=document.getElementById('picker-options');dialog.className='picker-dialog bus-dialog';dialog.querySelector('h2').textContent='Pilih armada bus';dialog.querySelector('#picker-description').textContent='Pilih bus untuk melihat posisi dan progres perjalanannya.';query.value='';query.placeholder='Cari kode atau nomor bus…';
    function paint(){const rows=fleet.filter(bus=>(bus.code+' '+bus.number).toLowerCase().includes(query.value.trim().toLowerCase()));document.getElementById('picker-count').textContent=rows.length+' armada';list.innerHTML=rows.length?'<div class="native-bus-grid">'+rows.map(bus=>`<button type="button" data-bus-option="${e(bus.id)}" aria-pressed="${bus.id===busId}"><img src="${photo(bus)}" width="200" height="100" alt="Ilustrasi armada Trans Jateng"><strong>Bus ${e(bus.number || bus.id)} · ${e(bus.code)}</strong><span>${e(routeFor(bus)?.title || '')}</span></button>`).join('')+'</div>':'<div class="picker-empty"><strong>Armada belum ditemukan.</strong><p>Coba kode atau nomor bus lain.</p></div>';}
    query.oninput=paint;list.onclick=event=>{const option=event.target.closest('[data-bus-option]');if(option){chooseBus(option.dataset.busOption);closeDialog(dialog);}};paint();openDialog(dialog,query);
  }));
  buildHomeSchematics();if(isMap)buildMap();render();
  let hubType='semua';
  function filterHubs(){const query=document.querySelector('[data-hub-query]')?.value.trim().toLocaleLowerCase('id') || '';let count=0;document.querySelectorAll('[data-hub-card]').forEach(card=>{const show=(hubType==='semua'||hubType===card.dataset.type)&&card.dataset.search.includes(query);card.hidden=!show;if(show)count++;});const label=document.querySelector('[data-hub-count]');if(label)label.textContent=count+' simpul ditampilkan';const empty=document.querySelector('[data-hub-empty]');if(empty)empty.hidden=count>0;}
  document.querySelectorAll('[data-hub-filter]').forEach(button=>button.addEventListener('click',()=>{hubType=button.dataset.hubFilter;document.querySelectorAll('[data-hub-filter]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));filterHubs();}));document.querySelector('[data-hub-query]')?.addEventListener('input',filterHubs);
  let topologyId=params.get('arah') || routes[0]?.id,topologyStop;
  function topology(){const panel=document.querySelector('[data-corridor-topology]'),current=routes.find(item=>item.id===topologyId);if(!panel)return;if(!current){errorBox(panel,'Data lintasan belum tersedia.');return;}
    const stops=current.stops,landmarks=stops.map((name,index)=>({name,index})).filter(({index})=>index===0||index===stops.length-1||index%Math.max(1,Math.floor(stops.length/5))===0);if(!stops.includes(topologyStop))topologyStop=stops[0];const at=stops.indexOf(topologyStop);
    panel.innerHTML=`<div class="topology-visual"><div class="topology-caption"><span>${e(current.title)}</span><span>Urutan halte · bukan peta geografis</span></div><div class="native-topology-scroll"><div class="native-topology-rail">${landmarks.map(stop=>`<button type="button" data-topology-stop="${e(stop.name)}" class="${stop.name===topologyStop?'is-selected':''}" aria-pressed="${stop.name===topologyStop}"><span>${stop.index+1}</span><strong>${e(stop.name)}</strong></button>`).join('')}</div></div><div class="topology-selection"><div><small>SIMPUL DIPILIH</small><h3>${e(topologyStop)}</h3><p>${at===0?'Awal lintasan':'Sebelumnya: '+e(stops[at-1])} · ${at===stops.length-1?'Akhir lintasan':'Berikutnya: '+e(stops[at+1])}</p></div><a class="service-button" href="/peta-halte?${new URLSearchParams({arah:current.id,halte:topologyStop})}">Pantau di peta</a></div></div>`;
    document.querySelectorAll('[data-topology-direction]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.topologyDirection===current.id)));
  }
  document.querySelector('[data-corridor-topology]')?.addEventListener('click',event=>{const button=event.target.closest('[data-topology-stop]');if(button){topologyStop=button.dataset.topologyStop;topology();}});
  document.querySelectorAll('[data-topology-direction]').forEach(button=>button.addEventListener('click',()=>{topologyId=button.dataset.topologyDirection;topology();}));
  document.querySelectorAll('[data-inspect-hub]').forEach(button=>button.addEventListener('click',()=>{const name=button.dataset.inspectHub,current=routes.find(route=>route.stops.includes(name));if(current){topologyId=current.id;topologyStop=name;topology();}document.getElementById('diagram').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}));topology();
  if(!data.demo && document.querySelector('[data-fleet-board],[data-map-drawing]')) {
    let pending=false;const controller=new AbortController();
    async function refresh(){if(pending||document.hidden)return;pending=true;try{const response=await fetch('/status-armada',{headers:{Accept:'application/json'},signal:controller.signal});if(!response.ok)throw new Error();const payload=await response.json();fleet=payload.fleet || [];render();}catch(error){if(error.name!=='AbortError')document.querySelectorAll('[data-bus-summary]').forEach(element=>errorBox(element,'Laporan armada belum dapat diperbarui.',refresh));}finally{pending=false;}}
    const poll=setInterval(refresh,15000);addEventListener('pagehide',()=>{clearInterval(poll);controller.abort();},{once:true});refresh();
  }
  addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
