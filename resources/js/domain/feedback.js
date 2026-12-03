export const feedbackTopics = {
  fasilitas: { label: 'Fasilitas halte', category: 'Keluhan' },
  armada: { label: 'Armada bus & supir', category: 'Keluhan' },
  tiket: { label: 'Tiket & pembayaran', category: 'Keluhan' },
  kebersihan: { label: 'Kebersihan & keamanan', category: 'Keluhan' },
  barang: { label: 'Barang tertinggal', category: 'Lainnya' }
};

export function wibDateTimeInput(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Jakarta', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function evidenceError(file) {
  if (!file) return '';
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !/\.(jpe?g|png|webp)$/i.test(file.name)) return 'Pilih foto JPG, PNG, atau WebP.';
  if (!file.size || file.size > 5 * 1024 * 1024) return 'Ukuran foto harus antara 1 byte dan 5 MB.';
  return '';
}

export function validateFeedbackDraft(draft, now = new Date()) {
  const errors = {}, location = String(draft.location || '').trim(), details = String(draft.details || '').trim(), contact = String(draft.contact || '').trim();
  if (!feedbackTopics[draft.topic]) errors.topic = 'Pilih kategori kendala.';
  if (!location || [...location].length > 200) errors.location = 'Isi lokasi kejadian, maksimal 200 karakter.';
  if (!details || [...details].length > 4000) errors.details = 'Isi rincian kejadian, maksimal 4.000 karakter.';
  const incident = new Date(draft.incident_at + ':00+07:00');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(draft.incident_at || '') || !Number.isFinite(incident.getTime()) || wibDateTimeInput(incident) !== draft.incident_at || incident.getTime() > now.getTime() + 5 * 60000) errors.incident_at = 'Isi waktu kejadian yang valid dalam WIB, bukan waktu mendatang.';
  if (!['standar','mendesak'].includes(draft.urgency)) errors.urgency = 'Pilih tingkat urgensi.';
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const isPhone = /^\+?[\d\s()-]+$/.test(contact) && /^\d{8,15}$/.test(contact.replace(/\D/g,''));
  if (contact && ([...contact].length > 160 || (!isEmail && !isPhone))) errors.contact = 'Masukkan nomor WhatsApp atau alamat email yang valid.';
  return errors;
}

// Preserve the richer UI fields inside the existing API's message until structured fields are available.
export function buildFeedbackPayload(draft, now = new Date()) {
  const errors = validateFeedbackDraft(draft, now);
  if (Object.keys(errors).length) { const error = new Error(Object.values(errors)[0]); error.fields = errors; throw error; }
  const topic = feedbackTopics[draft.topic], location = draft.location.trim();
  return {
    category: topic.category,
    subject: [...`${topic.label} · ${location}`].slice(0,150).join(''),
    message: [
      `Kategori kendala: ${topic.label}`,
      `Lokasi: ${location}`,
      `Waktu kejadian (WIB): ${draft.incident_at.replace('T',' ')}`,
      `Urgensi: ${draft.urgency === 'mendesak' ? 'Mendesak' : 'Standar'}`,
      `Kontak tindak lanjut: ${draft.contact?.trim() || 'Tidak dicantumkan'}`,
      '', 'Rincian kejadian:', draft.details.trim()
    ].join('\n')
  };
}
