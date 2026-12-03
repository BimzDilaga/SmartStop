export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
export const money = value => value == null ? 'Belum tersedia' : new Intl.NumberFormat('id-ID', {style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(value));
export const context = JSON.parse(document.getElementById('smartstop-data')?.textContent || '{}');
export async function api(path, {method='GET', body, signal} = {}) {
  const multipart = body instanceof FormData;
  const response = await fetch('/api/'+path.replace(/^\/+/, ''), {method, signal, credentials:'same-origin', headers:{Accept:'application/json','X-CSRF-TOKEN':document.querySelector('meta[name="csrf-token"]')?.content || '',...(!multipart && body != null ? {'Content-Type':'application/json'} : {})}, ...(body != null ? {body:multipart ? body : JSON.stringify(body)} : {})});
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(response.status >= 500 ? 'Layanan belum dapat dihubungi. Silakan coba lagi.' : payload.message || 'Permintaan belum dapat diproses.');
    error.status = response.status;
    throw error;
  }
  return payload.data ?? payload;
}
let toastTimer;
export function toast(message) {
  const element = document.getElementById('toast');
  if (!element) return;
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 5000);
}
export function errorBox(element, message, retry) {
  if (!element) return;
  element.replaceChildren();
  const text = document.createElement('p'); text.textContent = message; element.append(text);
  if (retry) { const button = document.createElement('button'); button.type='button'; button.className='service-button secondary'; button.textContent='Coba lagi'; button.addEventListener('click',retry); element.append(button); }
}
