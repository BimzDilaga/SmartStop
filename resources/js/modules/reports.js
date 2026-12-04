import { api, escapeHtml as e } from '../lib/http.js';
import { openDialog, reveal } from './site.js';
import { wibDateTimeInput, evidenceError, buildFeedbackPayload, validateFeedbackDraft } from '../domain/feedback.js';

export function initReports() {
  const form = document.querySelector('[data-report-form]'); if (!form) return;
  const $ = selector => document.querySelector(selector);
  const fields = Object.fromEntries(['location','incident_at','details','contact'].map(name => [name, form.elements.namedItem(name)]));
  const status = $('[data-report-status]'), submit = form.querySelector('.report-submit'), time = fields.incident_at;
  const fileInput = $('#report-evidence'), dropzone = $('[data-report-dropzone]'), preview = $('[data-report-file-preview]');
  const attachmentsEnabled = form.dataset.attachments === 'true';
  let busy = false, loadingHistory = false, evidence = null, previewUrl;
  time.value = wibDateTimeInput();
  const suppliedTopic = new URLSearchParams(location.search).get('kategori') || '';
  if (/bersih|antrean|aman/i.test(suppliedTopic)) form.querySelector('input[name="topic"][value="kebersihan"]').checked = true;
  function showStatus(message, kind = 'error') { status.textContent = message; status.dataset.kind = kind; status.hidden = false; }
  function update() {
    $('[data-report-char-count]').textContent = fields.details.value.length.toLocaleString('id-ID') + ' / 4.000';
    $('[data-report-urgent-note]').hidden = form.elements.namedItem('urgency').value !== 'mendesak';
  }
  form.addEventListener('input', event => { event.target.setCustomValidity?.(''); update(); });
  form.addEventListener('change', update);
  $('[data-report-login]')?.addEventListener('click', () => location.assign(form.dataset.admin === 'true' ? '/admin/masukan' : '/masuk'));

  function clearEvidence() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = undefined; evidence = null; fileInput.value = ''; fileInput.setCustomValidity('');
    preview.hidden = true; preview.querySelector('img').removeAttribute('src'); dropzone.querySelector('.report-upload-content').hidden = false;
  }
  function pickEvidence(file) {
    if (!attachmentsEnabled) return;
    const error = evidenceError(file);
    if (error) { clearEvidence(); showStatus(error); return; }
    clearEvidence(); if (!file) return;
    evidence = file; previewUrl = URL.createObjectURL(file); preview.querySelector('img').src = previewUrl;
    $('[data-report-file-name]').textContent = file.name; preview.hidden = false; dropzone.querySelector('.report-upload-content').hidden = true;
  }
  fileInput.addEventListener('change', () => pickEvidence(fileInput.files?.[0]));
  $('[data-report-remove-file]').addEventListener('click', clearEvidence);
  ['dragenter','dragover'].forEach(name => dropzone.addEventListener(name, event => { event.preventDefault(); if (attachmentsEnabled) dropzone.classList.add('is-dragging'); }));
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
  dropzone.addEventListener('drop', event => { event.preventDefault(); dropzone.classList.remove('is-dragging'); if (attachmentsEnabled) pickEvidence(event.dataTransfer?.files?.[0]); });

  async function loadHistory() {
    const panel = $('[data-report-history]'), refresh = $('[data-report-refresh]');
    if (!panel || loadingHistory) return;
    loadingHistory = true; if (refresh) refresh.disabled = true;
    try {
      const rows = await api('layanan/masukan');
      if (!Array.isArray(rows)) throw new Error('Daftar laporan belum dapat dimuat.');
      panel.innerHTML = rows.length ? '<div class="report-history-list">' + rows.map(row => `<article class="report-history-item"><div class="report-history-item-heading"><h3>${e(row.subject || row.category)}</h3><span data-state="${e(row.status)}">${e(row.status)}</span></div><p>${e(row.message)}</p>${row.response ? `<div class="report-response"><strong>Tanggapan operator</strong><p>${e(row.response)}</p></div>` : ''}</article>`).join('') + '</div>' : '<p class="report-history-empty">Belum ada laporan. Laporan yang berhasil kamu kirim dan tanggapan operator akan muncul di sini.</p>';
    } catch (error) { panel.innerHTML = `<p class="report-history-empty">${e(error.message)} Gunakan tombol Perbarui laporan untuk mencoba kembali.</p>`; }
    finally { loadingHistory = false; if (refresh) refresh.disabled = false; }
  }
  $('[data-report-refresh]')?.addEventListener('click', loadHistory);
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    if (form.dataset.authenticated !== 'true') { showStatus('Masuk ke akun penumpang atau supir untuk mengirim laporan.'); return; }
    const draft = Object.fromEntries(new FormData(form));
    const errors = validateFeedbackDraft(draft);
    Object.entries(errors).forEach(([name, message]) => fields[name]?.setCustomValidity(message));
    if (Object.keys(errors).length) { showStatus(Object.values(errors)[0]); form.reportValidity(); return; }
    const fileError = evidenceError(evidence); if (fileError) { showStatus(fileError); return; }
    busy = true; submit.disabled = true; submit.setAttribute('aria-busy','true');
    const buttonLabel = submit.querySelector('span'), originalLabel = buttonLabel.textContent;
    buttonLabel.textContent = 'Mengirim laporan…'; showStatus('Laporan sedang dikirim. Tunggu konfirmasi penerimaan.', 'pending');
    try {
      const payload = buildFeedbackPayload(draft); let body = payload;
      if (evidence && attachmentsEnabled) { body = new FormData(); Object.entries(payload).forEach(([key,value]) => body.append(key,value)); body.append('evidence',evidence); }
      await api('layanan/masukan',{ method:'POST', body });
      const selectedLocation = fields.location.value;
      form.reset(); fields.location.value = selectedLocation; time.value = wibDateTimeInput(); clearEvidence(); update();
      showStatus('Laporan berhasil diterima. Pantau tanggapan di daftar laporanmu.', 'success');
      loadHistory(); reveal(); openDialog($('#report-success-dialog'));
    } catch (error) { showStatus(error.status === 401 ? 'Sesimu sudah berakhir. Masuk kembali sebelum mengirim laporan.' : error.message); status.focus({preventScroll:false}); }
    finally { busy = false; submit.disabled = false; submit.removeAttribute('aria-busy'); buttonLabel.textContent = originalLabel; }
  });
  $('#report-success-dialog').addEventListener('close', () => $('[data-report-history]')?.scrollIntoView({ block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }));
  addEventListener('pagehide', () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, {once:true});
  update(); loadHistory();
}
