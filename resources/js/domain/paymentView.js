export const paymentLabels = {pending:'Menunggu pembayaran',paid:'Lunas',void:'Batal',expired:'Kedaluwarsa',failed:'Pembayaran gagal',cancelled:'Dibatalkan',refunded:'Dana dikembalikan',review:'Menunggu pemeriksaan',initializing:'Menyiapkan pembayaran',unknown:'Perlu pemeriksaan',created:'Belum dibayar'};
export const tripLabels = {reserved:'Belum naik',boarded:'Sudah naik',completed:'Perjalanan selesai',expired:'Tiket terlewat',cancelled:'Dibatalkan'};
export function paymentView(order) {
  const tickets = order.tickets || [], online = tickets.some(t => t.payment_method === 'midtrans');
  const paidCount = tickets.filter(t => t.payment_status === 'paid').length;
  const allPaid = tickets.length > 0 && paidCount === tickets.length;
  const allReserved = tickets.length > 0 && tickets.every(t => t.status === 'reserved');
  const refund = Boolean(order.payment?.needs_refund) || tickets.some(t=>t.status==='cancelled' && t.payment_status==='paid');
  const state = online ? (order.payment?.status || tickets[0]?.payment_status || 'created') : allPaid ? 'paid' : paidCount ? 'partial' : tickets[0]?.payment_status || 'unknown';
  const terminal = ['expired','failed','cancelled','refunded','void'].includes(state);
  const usable = !refund && !terminal && allReserved && (online ? state === 'paid' && allPaid : true);
  let label = state === 'partial' ? 'Sebagian dibayar' : paymentLabels[state] || 'Status belum tersedia';
  let tone = state === 'paid' && !refund ? 'success' : terminal || refund ? 'danger' : 'waiting';
  let description = online ? 'Selesaikan pembayaran melalui Midtrans. Status diperbarui setelah pembayaran dikonfirmasi.' : 'Bayar tunai kepada supir saat naik. Siapkan uang sesuai tarif tiap penumpang.';
  if (!online && state === 'pending') label = 'Bayar tunai saat naik';
  if (state === 'paid') description = 'Pembayaran sudah dikonfirmasi. Tunjukkan kode tiket kepada supir untuk pemeriksaan saat naik.';
  if (state === 'partial') description = `${paidCount} dari ${tickets.length} tiket sudah lunas. Sisa pembayaran mengikuti konfirmasi supir.`;
  if (state === 'initializing') description = 'Pembayaran sedang disiapkan. Periksa status sebelum mencoba kembali.';
  if (state === 'review' || state === 'unknown') description = 'Pembayaran masih perlu diperiksa. Perbarui status sebelum melakukan pembayaran lagi.';
  if (terminal) description = 'Periksa status pesanan sebelum melakukan perjalanan. Hubungi operator jika perlu bantuan.';
  if (refund) { label = 'Perlu tindak lanjut operator'; description = 'Ada tiket yang sudah dibayar tetapi dibatalkan atau terlewat. Periksa status tiap penumpang dan hubungi operator untuk pengembalian dana.'; }
  return {online,state,label,tone,description,allPaid,paidCount,usable,refund,terminal,canPay:online && allReserved && !terminal && !refund && !['paid','review','unknown','initializing'].includes(state),canCheck:online && Boolean(order.payment) && !['paid','refunded'].includes(state)};
}

export function ticketView(ticket, order) {
  const payment = paymentView(order);
  const unattributedRefund = payment.refund && !order.tickets.some(t=>['expired','cancelled'].includes(t.status));
  let label = tripLabels[ticket.status] || 'Status belum tersedia', tone = 'muted';
  if (ticket.status === 'reserved') {
    if (unattributedRefund || ['expired','failed','cancelled','refunded','void'].includes(ticket.payment_status)) { label = 'Tidak dapat digunakan'; tone = 'danger'; }
    else if (ticket.payment_method === 'midtrans' && ticket.payment_status !== 'paid') { label = 'Menunggu pembayaran'; tone = 'waiting'; }
    else { label = ticket.payment_status === 'paid' ? 'Siap diperiksa supir' : 'Bayar saat naik'; tone = ticket.payment_status === 'paid' ? 'success' : 'waiting'; }
  }
  if (ticket.status === 'expired' || ticket.status === 'cancelled') tone = 'danger';
  return {label,tone};
}
