import { context, money } from '../lib/http.js';

export function initTickets() {
  const page=document.querySelector('[data-ticket-form-page]');if(!page)return;
  const form=document.getElementById('ticket-form'), friends=document.querySelector('[data-companions]'), template=document.getElementById('companion-template');
  const plus=document.querySelector('[data-companion-plus]'),minus=document.querySelector('[data-companion-minus]');
  function update() {
    const rows=[...friends.querySelectorAll('[data-companion]')];
    rows.forEach((row,index)=>{row.querySelector('[data-companion-number]').textContent=index+1;row.querySelectorAll('[name]').forEach(input=>input.name=input.name.replace(/companions\[[^\]]+\]/,`companions[${index}]`));});
    plus.disabled=rows.length>=4;minus.disabled=!rows.length;document.querySelector('[data-companion-count]').textContent=rows.length;
    document.querySelectorAll('[data-ticket-quantity],[data-summary-quantity]').forEach(element=>element.textContent=rows.length+1);
    document.querySelector('[data-summary-total]').textContent=page.dataset.fare && (!rows.length || page.dataset.companionFare)?money(Number(page.dataset.fare)+Number(page.dataset.companionFare)*rows.length):'Belum tersedia';
    const values=new FormData(form),from=values.get('from'),to=values.get('to'),date=values.get('date'),time=values.get('time');
    document.querySelector('[data-summary-from]').textContent=from || 'Pilih halte asal';document.querySelector('[data-summary-to]').textContent=to || 'Pilih tujuan';
    const when=new Date(date+'T'+time+':00+07:00');
    document.querySelector('[data-summary-date]').textContent=Number.isFinite(when.getTime())?when.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'})+' · '+time+' WIB':'Pilih jadwal';
    const validRoute=context.transit?.directions.some(route=>{const first=route.stops.indexOf(from),last=route.stops.indexOf(to);return first>=0&&last>first;});
    const info=form.querySelector('.ticket-fields + .ticket-route-info p');
    if(info)info.textContent=validRoute?'Keberangkatan memakai jadwal contoh. Tarif dan ketersediaan resmi mengikuti konfirmasi operator.':'Pilih tujuan setelah halte keberangkatan pada arah yang sama.';
    const submit=document.querySelector('[form="ticket-form"]');submit.disabled=!validRoute||!page.dataset.fare||(rows.length>0&&!page.dataset.companionFare)||!Number.isFinite(when.getTime())||when<=new Date();
  }
  plus.addEventListener('click',()=>{if(friends.children.length>=4)return;const clone=template.content.cloneNode(true);friends.append(clone);update();friends.lastElementChild.querySelector('input')?.focus({preventScroll:true});});
  minus.addEventListener('click',()=>{friends.lastElementChild?.remove();update();});
  friends.addEventListener('click',event=>{if(event.target.closest('[data-remove-companion]')){event.target.closest('[data-companion]').remove();update();}});
  form.addEventListener('change',update);form.addEventListener('input',update);update();
}
