import {
    api,
    escapeHtml as e,
    money,
    toast,
    errorBox
} from '../lib/http.js';

const $ = selector => document.querySelector(selector);

const endpoint = 'admin/riwayat-pembelian';

const statuses = [
    ['pending', 'Pending', 'pending'],
    ['process', 'Process', 'active'],
    ['done', 'Done', 'completed']
];

const statusNames = {
    pending: 'Pending',
    process: 'Process',
    done: 'Done'
};

// ========================================
// STATUS TIKET
// ========================================

function ticketStatuses(row) {
    return statuses.map(([value, label, color]) => [
        label,
        Number(row[`${value}_count`] || 0),
        color
    ]).filter(([, count]) => count > 0);
}

function ticketLabel(row) {
    return ticketStatuses(row)
        .map(([label, count]) =>
            Number(row.quantity) === 1
                ? label
                : `${label} (${count})`
        ).join(', ') || '—';
}

function ticketNote(row) {
    const notes = [];

    if (Number(row.expired_count) > 0) {
        notes.push(`Kedaluwarsa: ${row.expired_count}`);
    }

    if (Number(row.cancelled_count) > 0) {
        notes.push(`Dibatalkan: ${row.cancelled_count}`);
    }

    return notes.join(', ');
}

function ticketStatusHtml(row) {
    const badges = ticketStatuses(row)
        .map(([label, count, color]) => `
            <span class="purchase-ticket-status purchase-ticket-${color}">
                ${e(label)}
                ${Number(row.quantity) > 1
                    ? `(${count})`
                    : ''}
            </span>
        `).join('');

    const note = ticketNote(row);

    return (badges || '—') +
        (note ? `<p><small>${e(note)}</small></p>` : '');
}

// ========================================
// STATISTIK
// ========================================

function statsHtml(stats) {
    const items = [
        [
            'Total transaksi',
            stats.total_orders,
            'Seluruh pesanan'
        ],
        [
            'Pending',
            stats.pending_tickets,
            'Tiket menunggu diproses'
        ],
        [
            'Process',
            stats.process_tickets,
            'Tiket sedang diproses'
        ],
        [
            'Done',
            stats.done_tickets,
            'Tiket selesai atau ditutup'
        ]
    ];

    return items.map(([label, value, note]) => `
        <article class="native-admin-stat">
            <span>${e(label)}</span>
            <strong>${e(value ?? '—')}</strong>
            <p>${e(note)}</p>
        </article>
    `).join('');
}

// ========================================
// RINGKASAN DASHBOARD
// ========================================

export async function initPurchaseSummary({ demo }) {
    const target = $('[data-dashboard-content]');

    if (!target) return;

    target.querySelector(
        '[data-purchase-section]'
    )?.remove();

    const section = document.createElement('section');

    section.className = 'native-admin-card';
    section.dataset.purchaseSection = '';
    section.style.marginTop = '24px';

    section.innerHTML = `
        <div class="service-section-heading">
            <div>
                <h2>Ringkasan pembelian tiket</h2>
                <p>Informasi transaksi pengguna SmartStop.</p>
            </div>

            <a class="admin-button"
               href="${demo ? '/demo/admin' : '/admin'}/riwayat-pembelian">
                Lihat riwayat
            </a>
        </div>

        <div data-purchase-summary>
            <p>Memuat transaksi...</p>
        </div>
    `;

    target.append(section);

    const content = section.querySelector(
        '[data-purchase-summary]'
    );

    if (demo) {
        content.textContent =
            'Data tersedia pada admin operasional.';
        return;
    }

    try {
        const data = await api(endpoint);

        content.innerHTML = `
            <div class="native-admin-stats">
                ${statsHtml(data.statistics)}
            </div>
        `;

    } catch (failure) {
        content.textContent = failure.message;
    }
}

// ========================================
// HALAMAN RIWAYAT PEMBELIAN
// ========================================

export function initPurchaseAdmin({ demo, ask }) {
    let rows = [];
    let page = 1;
    let totalPages = 1;
    let total = 0;
    let loading = false;
    let savingStatus = false;

    let requestController = null;
    let searchTimer = null;
    let detailVersion = 0;

    const search = $('[data-admin-query]');
    const filter = $('[data-admin-status]');
    const pageError = $('[data-admin-error]');
    const exportButton = $('[data-admin-export]');
    const tbody = $('[data-admin-tbody]');
    const thead = $('[data-admin-thead]');

    $('[data-admin-create]')?.remove();
    $('.native-admin-editor-layout')?.remove();

    search.placeholder =
        'Cari pemesan, ID, rute, atau halte...';

    filter.innerHTML = `
        <option value="">Semua status</option>
        <option value="pending">Pending</option>
        <option value="process">Process</option>
        <option value="done">Done</option>
    `;

    if (exportButton) {
        exportButton.textContent =
            'Ekspor halaman CSV';
    }

    // ========================================
    // PAGINATION
    // ========================================

    function syncButtons() {
        $('[data-admin-prev]').disabled =
            loading || page <= 1;

        $('[data-admin-next]').disabled =
            loading || page >= totalPages;

        if (exportButton) {
            exportButton.disabled =
                loading || !rows.length;
        }
    }

    // ========================================
    // TABEL RIWAYAT PEMBELIAN
    // ========================================

    function renderTable() {
        const table = thead.closest('table');

        if (table) {
            table.style.width = 'max-content';
            table.style.minWidth = '100%';
            table.style.tableLayout = 'auto';

            if (table.parentElement) {
                table.parentElement.style.maxWidth =
                    '100%';

                table.parentElement.style.overflowX =
                    'auto';
            }
        }

        thead.innerHTML = `
            <tr>
                <th>ID Pesanan</th>
                <th>Pemesan</th>
                <th>Tanggal Pembelian</th>
                <th>Tanggal Perjalanan</th>
                <th>Rute</th>
                <th>Asal</th>
                <th>Tujuan</th>
                <th>Jumlah Tiket</th>
                <th>Total Harga</th>
                <th>Status</th>
                <th>Aksi</th>
            </tr>
        `;

        tbody.innerHTML = rows.length

            ? rows.map(row => `
                <tr>
                    <td>#${e(row.id)}</td>
                    <td>${e(row.buyer_name)}</td>
                    <td>${e(row.created_at)}</td>
                    <td>${e(row.service_date)}</td>
                    <td>${e(row.route_name)}</td>
                    <td>${e(row.origin)}</td>
                    <td>${e(row.destination)}</td>
                    <td>${e(row.quantity)}</td>
                    <td>${e(money(row.total))}</td>

                    <td>
                        ${ticketStatusHtml(row)}
                    </td>

                    <td>
                        <button
                            type="button"
                            class="service-text-button"
                            data-edit-ticket="${e(row.id)}"
                        >
                            Ubah status
                        </button>
                        <button type="button" class="service-text-button danger" data-edit-ticket="${e(row.id)}">Batalkan tiket</button>
                    </td>
                </tr>
            `).join('')

            : `
                <tr>
                    <td colspan="11"
                        class="native-table-empty">
                        Belum ada transaksi yang sesuai.
                    </td>
                </tr>
            `;

        table?.querySelectorAll('th, td')
            .forEach(cell => {
                cell.style.whiteSpace = 'nowrap';
                cell.style.wordBreak = 'normal';
                cell.style.overflowWrap = 'normal';
                cell.style.padding = '18px 20px';
                cell.style.verticalAlign = 'middle';
            });

        $('[data-admin-result-count]').textContent =
            `Menampilkan ${rows.length} dari ${total} transaksi`;

        $('[data-admin-page-label]').textContent =
            `Halaman ${page} / ${totalPages}`;

        syncButtons();
    }

    // ========================================
    // AMBIL DATA DATABASE
    // ========================================

    async function load() {
        requestController?.abort();

        const controller = new AbortController();

        requestController = controller;
        loading = true;
        pageError.hidden = true;

        syncButtons();

        try {
            let data;

            if (demo) {
                data = {
                    statistics: {
                        total_orders: 0,
                        pending_tickets: 0,
                        process_tickets: 0,
                        done_tickets: 0
                    },
                    items: [],
                    current_page: 1,
                    last_page: 1,
                    total: 0
                };

            } else {
                const params = new URLSearchParams({
                    page: String(page),
                    search: search.value.trim()
                });

                if (filter.value) {
                    params.set('status', filter.value);
                }

                data = await api(
                    `${endpoint}?${params.toString()}`,
                    {
                        signal: controller.signal
                    }
                );
            }

            if (controller.signal.aborted) return;

            rows = data.items || [];

            page = Number(data.current_page) || 1;
            totalPages = Number(data.last_page) || 1;
            total = Number(data.total) || 0;

            if (page > totalPages) {
                page = totalPages;
                await load();
                return;
            }

            $('[data-admin-stats]').innerHTML =
                statsHtml(data.statistics);

            renderTable();

        } catch (failure) {
            if (
                failure.name === 'AbortError' ||
                controller.signal.aborted
            ) return;

            rows = [];
            total = 0;
            page = 1;
            totalPages = 1;

            renderTable();

            $('[data-admin-stats]').innerHTML =
                statsHtml({});

            pageError.hidden = false;

            errorBox(
                pageError,
                failure.message,
                load
            );

        } finally {
            if (requestController === controller) {
                loading = false;
                syncButtons();
            }
        }
    }

    // ========================================
    // PANEL EDIT STATUS
    // ========================================

    const detailPanel = document.createElement('section');

    detailPanel.className = 'native-admin-card';
    detailPanel.style.marginTop = '24px';
    detailPanel.hidden = true;

    const tableContainer =
        tbody.closest('.native-admin-card') ||
        tbody.closest('table').parentElement;

    tableContainer.insertAdjacentElement(
        'afterend',
        detailPanel
    );

    async function openTicketEditor(orderId) {
        const version = ++detailVersion;

        detailPanel.hidden = false;

        detailPanel.innerHTML = `
            <h2>Ubah status tiket</h2>
            <p>Memuat data tiket...</p>
        `;

        try {
            const tickets = await api(
                `${endpoint}/${encodeURIComponent(orderId)}/tiket`
            );

            if (version !== detailVersion) return;

            detailPanel.innerHTML = `
                <div class="service-section-heading">
                    <div>
                        <h2>Detail tiket #${e(orderId)}</h2>
                        <p>Kelola status atau batalkan tiket per penumpang. Riwayat pembayaran tetap disimpan.</p>
                    </div>

                    <button
                        type="button"
                        class="admin-button secondary"
                        data-close-ticket-editor
                    >
                        Tutup
                    </button>
                </div>

                ${tickets.map(ticket => `
                    <div class="native-admin-card"
                         style="margin-top:16px">

                        <h3>${e(ticket.name)}</h3>

                        <p>
                            Kategori:
                            ${e(ticket.category)}
                        </p>

                        <p>
                            Tarif:
                            ${e(money(ticket.fare))}
                        </p>

                        <p>
                            Status saat ini:
                            <strong>
                                ${e(statusNames[ticket.status] || '—')}
                            </strong>
                        </p>

                        ${ticket.operational_status === 'expired'
                            ? '<p>Keterangan: Tiket kedaluwarsa.</p>'
                            : ticket.operational_status === 'cancelled'
                                ? '<p>Keterangan: Tiket dibatalkan.</p>'
                                : ''}

                        <form
                            data-ticket-status-form ${ticket.operational_status === 'cancelled' ? 'hidden' : ''}
                            data-code="${e(ticket.code)}"
                            data-order="${e(orderId)}"
                            data-current-status="${e(ticket.status)}"
                        >

                            <div class="native-admin-form-grid">

                                <label>
                                    Status baru

                                    <select name="status" required>

                                        ${statuses.map(
                                            ([value, label]) => `
                                                <option
                                                    value="${e(value)}"
                                                    ${ticket.status === value
                                                        ? 'selected'
                                                        : ''}
                                                >
                                                    ${e(label)}
                                                </option>
                                            `
                                        ).join('')}

                                    </select>
                                </label>

                                <label>
                                    Alasan perubahan (opsional)

                                    <textarea
                                        name="reason"
                                        maxlength="250"
                                        rows="3"
                                        placeholder="Masukkan alasan jika diperlukan..."
                                    ></textarea>
                                </label>

                            </div>

                            <p
                                class="native-admin-form-error"
                                data-ticket-error
                                role="status"
                            ></p>

                            <button
                                type="submit"
                                class="admin-button"
                            >
                                Simpan perubahan
                            </button>

                        </form>
                        <p>Pembayaran: <strong>${e(ticket.payment_status === 'paid' ? 'Lunas' : ticket.payment_status === 'refunded' ? 'Dana dikembalikan' : 'Belum lunas')}</strong></p>
                        ${ticket.operational_status === 'cancelled' ? `<p>Alasan pembatalan: ${e(ticket.admin_status_reason || '—')}</p>${ticket.payment_status === 'paid' ? '<p>Pengembalian dana perlu ditindaklanjuti operator.</p>' : ''}` : ''}
                        ${!['cancelled','boarded','completed'].includes(ticket.operational_status) ? `<form data-ticket-cancel-form data-order="${e(orderId)}" data-code="${e(ticket.code)}" class="admin-ticket-cancellation"><h4>Batalkan tiket</h4><p>${ticket.payment_status === 'paid' ? 'Tiket sudah lunas. Pembatalan tidak otomatis mengembalikan uang.' : 'Tiket tidak dapat dipakai naik bus setelah dibatalkan.'}</p><label class="ticket-field"><span>Alasan pembatalan</span><textarea name="reason" required minlength="10" maxlength="250" rows="2"></textarea></label><p class="native-admin-form-error" role="status" data-cancel-error></p><button class="admin-button secondary" type="submit">Batalkan tiket penumpang ini</button></form>` : ''}

                    </div>
                `).join('')}

                ${tickets.length === 0
                    ? '<p>Belum ada detail tiket.</p>'
                    : ''}
            `;

            detailPanel.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });

        } catch (failure) {
            if (version !== detailVersion) return;

            errorBox(
                detailPanel,
                failure.message,
                () => openTicketEditor(orderId)
            );

            const close = document.createElement('button');

            close.type = 'button';
            close.className = 'admin-button secondary';
            close.dataset.closeTicketEditor = '';
            close.textContent = 'Tutup';

            detailPanel.append(close);
        }
    }

    // ========================================
    // BUKA EDIT STATUS
    // ========================================

    tbody.addEventListener('click', event => {
        const button = event.target.closest(
            '[data-edit-ticket]'
        );

        if (!button || savingStatus || loading) return;

        if (demo) {
            toast('Fitur tersedia pada admin operasional.');
            return;
        }

        openTicketEditor(button.dataset.editTicket);
    });

    // ========================================
    // TUTUP EDIT STATUS
    // ========================================

    detailPanel.addEventListener('click', event => {
        if (
            event.target.closest('[data-close-ticket-editor]') &&
            !savingStatus
        ) {
            detailVersion++;
            detailPanel.hidden = true;
        }
    });

    // ========================================
    // SIMPAN STATUS SECARA FLEKSIBEL
    // ========================================

    detailPanel.addEventListener('submit', event => {
        const cancellation=event.target.closest('[data-ticket-cancel-form]');
        if(cancellation) {
            event.preventDefault();if(savingStatus || !cancellation.reportValidity())return;
            const reason=cancellation.querySelector('[name=reason]').value.trim(), error=cancellation.querySelector('[data-cancel-error]');
            if(reason.length<10){error.textContent='Alasan minimal 10 karakter.';return;}
            ask('Batalkan tiket penumpang ini? Tiket tidak bisa dipakai naik bus. Riwayat dan pembayaran tetap tercatat; dana tidak otomatis dikembalikan.',async()=>{
                if(savingStatus || !cancellation.isConnected)return;savingStatus=true;
                const button=cancellation.querySelector('[type=submit]');button.disabled=true;error.textContent='Membatalkan…';
                try {
                    const result=await api(`${endpoint}/${encodeURIComponent(cancellation.dataset.order)}/tiket/${encodeURIComponent(cancellation.dataset.code)}/batalkan`,{method:'POST',body:{reason}});
                    toast(result.message);await load();await openTicketEditor(cancellation.dataset.order);
                } catch(failure){error.textContent=failure.message;}finally{savingStatus=false;button.disabled=false;}
            });
            return;
        }
        const form = event.target.closest(
            '[data-ticket-status-form]'
        );

        if (!form) return;

        event.preventDefault();

        if (savingStatus) return;

        const formData = new FormData(form);

        const status = String(
            formData.get('status') ?? ''
        );

        const reason = String(
            formData.get('reason') ?? ''
        ).trim();

        const error = form.querySelector(
            '[data-ticket-error]'
        );

        error.textContent = '';

        if (!['pending', 'process', 'done'].includes(status)) {
            error.textContent = 'Pilih status yang valid.';
            return;
        }

        if (status === form.dataset.currentStatus) {
            toast('Status tiket belum berubah.');
            return;
        }

        if (reason.length > 250) {
            error.textContent =
                'Alasan maksimal 250 karakter.';
            return;
        }

        if (typeof ask !== 'function') {
            error.textContent =
                'Dialog konfirmasi admin belum terhubung.';
            return;
        }

        const orderId = form.dataset.order;
        const code = form.dataset.code;

        ask(
            'Yakin ingin mengubah status menjadi ' +
            statusNames[status] + '?',

            async () => {
                if (savingStatus || !form.isConnected) return;

                savingStatus = true;

                const button = form.querySelector(
                    'button[type="submit"]'
                );

                button.disabled = true;

                try {
                    await api(
                        `${endpoint}/${encodeURIComponent(orderId)}/tiket/${encodeURIComponent(code)}/status`,
                        {
                            method: 'PUT',
                            body: {
                                status,
                                reason: reason || null
                            }
                        }
                    );

                    toast('Status berhasil diperbarui.');

                    await load();
                    await openTicketEditor(orderId);

                } catch (failure) {
                    error.textContent = failure.message;

                } finally {
                    savingStatus = false;
                    button.disabled = false;
                }
            }
        );
    });

    // ========================================
    // PENCARIAN DAN FILTER
    // ========================================

    search.addEventListener('input', () => {
        clearTimeout(searchTimer);

        searchTimer = setTimeout(() => {
            page = 1;
            load();
        }, 300);
    });

    filter.addEventListener('change', () => {
        clearTimeout(searchTimer);
        page = 1;
        load();
    });

    $('[data-admin-prev]').addEventListener('click', () => {
        if (page > 1 && !loading) {
            page--;
            load();
        }
    });

    $('[data-admin-next]').addEventListener('click', () => {
        if (page < totalPages && !loading) {
            page++;
            load();
        }
    });

    $('[data-admin-reload]').addEventListener('click', () => {
        if (!savingStatus) load();
    });

    // ========================================
    // EXPORT CSV
    // ========================================

    exportButton?.addEventListener('click', () => {
        if (!rows.length || loading) {
            toast('Belum ada data untuk diekspor.');
            return;
        }

        const csvRows = [
            [
                'ID Pesanan',
                'Pemesan',
                'Tanggal Pembelian',
                'Tanggal Perjalanan',
                'Rute',
                'Asal',
                'Tujuan',
                'Jumlah Tiket',
                'Total Harga',
                'Status',
                'Keterangan'
            ],

            ...rows.map(row => [
                row.id,
                row.buyer_name,
                row.created_at,
                row.service_date,
                row.route_name,
                row.origin,
                row.destination,
                row.quantity,
                row.total,
                ticketLabel(row),
                ticketNote(row)
            ])
        ];

        const csv = csvRows.map(row =>
            row.map(value =>
                '"' +
                String(value ?? '')
                    .replace(/^\s*[=+@-]|^[\t\r\n]/, "'$&")
                    .replaceAll('"', '""') +
                '"'
            ).join(',')
        ).join('\r\n');

        const url = URL.createObjectURL(
            new Blob(
                ['\ufeff' + csv],
                { type: 'text/csv;charset=utf-8' }
            )
        );

        const link = document.createElement('a');

        link.href = url;
        link.download =
            `smartstop-riwayat-pembelian-halaman-${page}.csv`;

        link.click();

        setTimeout(
            () => URL.revokeObjectURL(url),
            1000
        );
    });

    load();
}
