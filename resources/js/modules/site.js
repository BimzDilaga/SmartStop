import { api, context, escapeHtml as e } from '../lib/http.js';

let opener;
export function openDialog(dialog, initial) {
  opener = document.activeElement;
  dialog.showModal(); document.body.classList.add('dialog-open');
  (initial || dialog.querySelector('button,input,select'))?.focus();
}
export function closeDialog(dialog) { dialog.close(); }
let revealObserver;
export function reveal(root=document) {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  revealObserver ||= new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); } }), {threshold:.06});
  root.querySelectorAll('[data-reveal]:not(.is-visible)').forEach(element => { if(element.getBoundingClientRect().top >= innerHeight) { element.classList.add('await-reveal'); revealObserver.observe(element); } });
}
export function initSite() {
  const hash = location.hash.slice(1);
  const oldRoutes={beranda:'/',jadwal:'/jadwal',peta:'/peta-halte',koridor:'/koridor',infrastruktur:'/infrastruktur',tiket:'/tiket',pembayaran:'/pembayaran',struk:'/struk',lapor:'/lapor',profil:'/profil',masuk:'/masuk',daftar:'/daftar',pulihkan:'/pulihkan'};
  if (location.pathname === '/' && oldRoutes[hash]) location.replace(oldRoutes[hash]);
  else if(location.pathname === '/' && /^admin(?:\/(dashboard|jadwal|rute|halte|kendaraan|tarif|informasi|masukan|akun|verifikasi))?$/.test(hash)) location.replace('/'+hash);
  const navbar=document.querySelector('[data-navbar]');
  const updateNavbar=()=>navbar?.classList.toggle('is-scrolled',scrollY>24);
  updateNavbar(); addEventListener('scroll',updateNavbar,{passive:true});
  const menu=document.querySelector('[data-menu-toggle]'), nav=document.getElementById('site-navigation');
  menu?.addEventListener('click',()=>{const expanded=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(expanded));nav.classList.toggle('is-open',expanded);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){menu?.setAttribute('aria-expanded','false');nav?.classList.remove('is-open');}});
  document.querySelectorAll('dialog').forEach(dialog=>{
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeDialog(dialog);}});
    dialog.addEventListener('close',()=>{document.body.classList.remove('dialog-open');opener?.focus({preventScroll:true});});
    dialog.querySelectorAll('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>closeDialog(dialog)));
    dialog.addEventListener('click',event=>{const box=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom))closeDialog(dialog);});
  });
  const picker=document.getElementById('select-dialog'), query=document.getElementById('picker-query'), list=document.getElementById('picker-options'), count=document.getElementById('picker-count');
  let activePicker=null, options=[];
  function renderStops() {
    const rows=options.filter(name=>name.toLocaleLowerCase('id').includes(query.value.trim().toLocaleLowerCase('id')));
    const input=activePicker.querySelector('input');
    const partner=activePicker.closest('form')?.querySelector(`input[name="${input.name==='from'?'to':'from'}"]`)?.value;
    count.textContent=rows.length+' halte ditemukan';
    list.innerHTML=rows.length?'<ul>'+rows.map(name=>`<li><button type="button" data-picker-value="${e(name)}" aria-pressed="${input.value===name}" ${name===partner?'disabled':''}><span class="stop-option-icon">◎</span><span><strong>${e(name)}</strong><small>${name===partner?'Sudah dipakai sebagai halte pasangan':input.value===name?'Pilihan saat ini':'Titik singgah koridor'}</small></span>${input.value===name?'<span class="option-check">✓</span>':''}</button></li>`).join('')+'</ul>':'<div class="picker-empty"><strong>Halte belum ditemukan.</strong><p>Coba nama yang lebih singkat.</p></div>';
  }
  document.querySelectorAll('[data-open-stops]').forEach(button=>button.addEventListener('click',()=>{
    activePicker=button.closest('[data-stop-picker]'); options=JSON.parse(activePicker.dataset.options);query.value='';
    picker.className='picker-dialog stop-dialog';picker.querySelector('h2').textContent=button.getAttribute('aria-label');picker.querySelector('#picker-description').textContent='Cari dan pilih titik singgah perjalananmu.';query.placeholder='Cari halte atau terminal…';query.oninput=renderStops;renderStops();
    list.onclick=event=>{const option=event.target.closest('[data-picker-value]');if(!option)return;const input=activePicker.querySelector('input');input.value=option.dataset.pickerValue;activePicker.querySelector('[data-stop-label]').textContent=input.value;input.dispatchEvent(new Event('change',{bubbles:true}));closeDialog(picker);};
    openDialog(picker,query);
  }));
  document.querySelectorAll('[data-toggle-password]').forEach(button=>button.addEventListener('click',()=>{const field=document.getElementById(button.dataset.togglePassword);field.type=field.type==='password'?'text':'password';button.textContent=field.type==='password'?'Lihat':'Sembunyikan';}));
  const authTypeGroup=document.querySelector('[data-auth-type-group]');
  if(authTypeGroup){
    const authMode=authTypeGroup.dataset.authMode, poster=document.querySelector('[data-auth-poster]'), intro=document.getElementById('intro'), cardField=document.querySelector('[data-auth-card-field]'), cardInput=cardField?.querySelector('[data-card-input]');
    const syncAuthType=()=>{
      const selected=authTypeGroup.querySelector('input[name="category"]:checked')?.value==='pelajar'?'pelajar':'umum';
      const isStudent=selected==='pelajar';
      if(poster)poster.src='/images/poster-'+(isStudent?'31':(authMode==='daftar'?'30':'29'))+'.png';
      if(intro&&authMode==='masuk')intro.textContent=isStudent?'Masuk sebagai Pelajar / Mahasiswa untuk mengakses tarif pelajar.':'Masuk ke akunmu untuk melanjutkan.';
      if(cardField){cardField.hidden=!isStudent;cardField.querySelectorAll('input').forEach(input=>{input.disabled=!isStudent;input.required=isStudent;});}
    };
    authTypeGroup.addEventListener('change',syncAuthType);
    syncAuthType();
  }
  document.querySelectorAll('[data-print]').forEach(button=>button.addEventListener('click',()=>window.print()));
  document.addEventListener('change',event=>{
    const input=event.target.closest('[data-card-input]');if(!input)return;const file=input.files?.[0];
    const invalid=file&&(file.size<1||file.size>5*1024*1024||!/^image\/(jpeg|png)$|^application\/pdf$/.test(file.type)||! /\.(jpe?g|png|pdf)$/i.test(file.name));
    input.setCustomValidity(invalid?'Pilih JPG, PNG, atau PDF berukuran maksimal 5 MB.':'');
    const label=input.closest('label')?.querySelector('[data-file-label]');if(label)label.textContent=file?file.name:(label.dataset.defaultLabel||'Pilih file kartu pelajar');
    input.closest('.student-card-dropzone')?.classList.toggle('has-file',Boolean(file&&!invalid));if(invalid)input.reportValidity();
  });
  document.querySelectorAll('[data-facility]').forEach(button=>button.addEventListener('click',()=>{
    const id=button.dataset.facility;document.querySelectorAll('[data-facility]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.facility===id)));
    document.querySelectorAll('[data-shelter]').forEach(element=>{element.classList.remove('active-access','active-information','active-boarding');element.classList.add('active-'+id);});
    document.querySelectorAll('[data-facility-caption]').forEach(element=>element.textContent={access:'Zona tunggu & aksesibilitas',information:'Informasi rute & kanopi peneduh',boarding:'Area naik & turun penumpang'}[id]);
  }));
  const facilityDetails = document.querySelector('[data-facility-details]');
  if (facilityDetails && !context.transit?.demo) {
    const picker = document.querySelector('input[name="facility"]');
    api('halte').then(rows => {
      function renderStop() {
        const stop = rows.find(row => row.name === picker.value);
        facilityDetails.replaceChildren();
        const text = document.createElement('p');
        text.textContent = stop?.verified ? (stop.facilities.join(', ') || 'Fasilitas belum dicatat.') + ' · Koordinat ' + stop.lat + ', ' + stop.lng : 'Menunggu verifikasi operator.';
        facilityDetails.append(text);
        if (stop?.verified && stop.photo_url) {
          const img = document.createElement('img'); img.src = stop.photo_url; img.alt = 'Foto halte ' + stop.name; img.loading = 'lazy'; img.style.maxWidth = '100%'; facilityDetails.append(img);
        }
      }
      picker.addEventListener('change', renderStop); renderStop();
    }).catch(err => facilityDetails.textContent = err.message);
  }
  document.querySelector('input[name="facility"]')?.addEventListener('change',event=>{document.querySelector('[data-facility-stop]').textContent=event.target.value;});
  document.querySelector('[data-form-errors]')?.focus();
  reveal();
}
