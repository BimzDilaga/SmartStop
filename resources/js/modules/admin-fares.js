import {
    api,
    escapeHtml as e,
    money,
    toast,
    errorBox
} from '../lib/http.js';

export function initFareAdmin({
    demo,
    ask,
    initialRows = []
}) {
    const $ = selector => document.querySelector(selector);

    const form = $('[data-admin-form]');
    const save = $('[data-admin-save]');
    const error = $('[data-admin-form-error]');
    const pageError = $('[data-admin-error]');

    const defaults = ['umum', 'pelajar', 'mahasiswa'];

    let rows = initialRows.map((row, index) => ({
        ...row,
        id: row.id ?? index + 1,
        label: row.label ??
            row.category.charAt(0).toUpperCase() +
            row.category.slice(1)
    }));

    let filtered = [];
    let current = null;
    let page = 1;
    let dirty = false;
    let busy = false;
    let ready = false;

    function syncButton() {
        save.disabled = busy || !ready;
    }

    function guard(action) {
        if (busy || !ready) return;

        if (dirty) {
            ask(
                'Buang perubahan yang belum disimpan?',
                action
            );
        } else {
            action();
        }
    }

    // STATISTIK
    function renderStats() {
        const getFare = category => {
            const row = rows.find(
                r => r.category === category
            );

            return row
                ? money(row.nominal)
                : 'Belum tersedia';
        };

        const stats = [
            ['Total kategori', rows.length, 'Kategori tarif'],
            ['Tarif umum', getFare('umum'), 'Per perjalanan'],
            ['Tarif pelajar', getFare('pelajar'), 'Per perjalanan'],
            ['Tarif mahasiswa', getFare('mahasiswa'), 'Per perjalanan']
        ];

        $('[data-admin-stats]').innerHTML =
            stats.map(([label, value, note]) => `
                <article class="native-admin-stat">
                    <span>${e(label)}</span>
                    <strong>${e(value)}</strong>
                    <p>${e(note)}</p>
                </article>
            `).join('');
    }

    // TABEL
    function renderTable() {
        const query = $('[data-admin-query]')
            .value.trim().toLocaleLowerCase('id');

        filtered = rows.filter(row =>
            `${row.label} ${row.nominal}`
                .toLocaleLowerCase('id')
                .includes(query)
        );

        const totalPages = Math.max(
            1,
            Math.ceil(filtered.length / 10)
        );

        page = Math.max(
            1,
            Math.min(page, totalPages)
        );

        const visible = filtered.slice(
            (page - 1) * 10,
            page * 10
        );

        $('[data-admin-thead]').innerHTML = `
            <tr>
                <th>Kategori</th>
                <th>Nominal</th>
                <th>Aksi</th>
            </tr>
        `;

        $('[data-admin-tbody]').innerHTML =
            visible.length
            ? visible.map(row => `
                <tr>
                    <td>${e(row.label)}</td>
                    <td>${e(money(row.nominal))}</td>
                    <td>
                        <button
                            type="button"
                            class="service-text-button"
                            data-admin-edit="${e(row.id)}"
                        >
                            Ubah
                        </button>

                        <button
                            type="button"
                            class="service-text-button danger"
                            data-admin-delete="${e(row.id)}"
                        >
                            Hapus
                        </button>
                    </td>
                </tr>
            `).join('')
            : `
                <tr>
                    <td colspan="3" class="native-table-empty">
                        Belum ada data tarif.
                    </td>
                </tr>
            `;

        $('[data-admin-result-count]').textContent =
            `Menampilkan ${visible.length} dari ${filtered.length} data`;

        $('[data-admin-page-label]').textContent =
            `Halaman ${page} / ${totalPages}`;

        $('[data-admin-prev]').disabled = page <= 1;
        $('[data-admin-next]').disabled = page >= totalPages;
    }

    // FORM TAMBAH / UBAH
    function openEditor(row = null, scroll = false) {
        current = row;
        dirty = false;

        form.hidden = false;

        $('[data-admin-editor-title]').textContent =
            row ? 'Ubah tarif' : 'Tambah tarif';

        $('[data-admin-fields]').innerHTML = `
            <label>
                Nama kategori
                <input
                    type="text"
                    name="label"
                    maxlength="100"
                    placeholder="Contoh: Lansia"
                    value="${e(row?.label ?? '')}"
                    required
                >
            </label>

            <label>
                Nominal tarif (Rp)
                <input
                    type="number"
                    name="nominal"
                    min="0"
                    max="1000000"
                    step="1"
                    placeholder="Contoh: 1500"
                    value="${e(row?.nominal ?? '')}"
                    required
                >
            </label>
        `;

        error.textContent = '';

        save.textContent = row
            ? 'Simpan perubahan'
            : 'Tambah tarif';

        $('[data-admin-preview]').innerHTML = row
            ? `
                <dl class="native-detail-list">
                    <div>
                        <dt>Kategori</dt>
                        <dd>${e(row.label)}</dd>
                    </div>
                    <div>
                        <dt>Nominal</dt>
                        <dd>${e(money(row.nominal))}</dd>
                    </div>
                    <div>
                        <dt>Penggunaan</dt>
                        <dd>${defaults.includes(row.category)
                            ? 'Kategori akun ' + e(row.category)
                            : 'Kategori tambahan'}</dd>
                    </div>
                </dl>
            `
            : `
                <p class="service-description">
                    Masukkan nama kategori dan nominal tarif.
                    Nama kategori dapat ditentukan sendiri.
                </p>
            `;

        syncButton();

        if (scroll) {
            $('#admin-editor').scrollIntoView({
                block: 'start',
                behavior: 'smooth'
            });
        }
    }

    // AMBIL DATA DATABASE
    async function load() {
        ready = false;
        syncButton();

        pageError.hidden = true;

        try {
            if (!demo) {
                rows = await api('admin/tarif');
            }

            ready = true;

            renderStats();
            renderTable();
            openEditor();

        } catch (failure) {
            pageError.hidden = false;

            errorBox(
                pageError,
                failure.message,
                load
            );

        } finally {
            syncButton();
        }
    }

    // CREATE DAN UPDATE
    form.addEventListener('submit', async event => {
        event.preventDefault();

        if (busy || !ready) return;

        error.textContent = '';

        const formData = new FormData(form);

        const label = String(
            formData.get('label') ?? ''
        ).trim();

        const rawNominal = String(
            formData.get('nominal') ?? ''
        ).trim();

        const nominal = Number(rawNominal);

        if (!label || label.length > 100) {
            error.textContent =
                'Nama kategori wajib diisi.';
            return;
        }

        if (
            rawNominal === '' ||
            !Number.isInteger(nominal) ||
            nominal < 0 ||
            nominal > 1000000
        ) {
            error.textContent =
                'Nominal tarif tidak valid.';
            return;
        }

        const normalized = label.toLocaleLowerCase('id');

        if (rows.some(row =>
            row.label.toLocaleLowerCase('id') === normalized &&
            String(row.id) !== String(current?.id)
        )) {
            error.textContent =
                'Kategori sudah tersedia.';
            return;
        }

        if (
            current &&
            defaults.includes(normalized) &&
            normalized !== current.category
        ) {
            error.textContent =
                'Nama ini khusus kategori akun bawaan.';
            return;
        }

        busy = true;
        syncButton();

        try {
            const body = { label, nominal };

            if (demo) {
                if (current) {
                    rows = rows.map(row =>
                        String(row.id) === String(current.id)
                            ? { ...row, ...body }
                            : row
                    );
                } else {
                    if (
                        defaults.includes(normalized) &&
                        rows.some(row => row.category === normalized)
                    ) {
                        throw new Error(
                            'Kategori akun tersebut sudah tersedia.'
                        );
                    }

                    const id = Math.max(
                        0,
                        ...rows.map(r => Number(r.id) || 0)
                    ) + 1;

                    rows.push({
                        id,
                        category: defaults.includes(normalized)
                            ? normalized
                            : 'custom-' + id,
                        ...body
                    });
                }

            } else if (current) {
                await api(
                    'admin/tarif/' +
                    encodeURIComponent(current.id),
                    {
                        method: 'PUT',
                        body
                    }
                );

            } else {
                await api('admin/tarif', {
                    method: 'POST',
                    body
                });
            }

            const message = current
                ? 'Tarif berhasil diperbarui.'
                : 'Tarif berhasil ditambahkan.';

            dirty = false;

            toast(
                demo ? message + ' (Pratinjau)' : message
            );

            await load();

        } catch (failure) {
            error.textContent = failure.message;

        } finally {
            busy = false;
            syncButton();
        }
    });

    // UBAH DAN HAPUS
    $('[data-admin-tbody]').addEventListener(
        'click',
        event => {
            if (busy || !ready) return;

            const edit = event.target.closest(
                '[data-admin-edit]'
            );

            const remove = event.target.closest(
                '[data-admin-delete]'
            );

            if (edit) {
                const row = rows.find(r =>
                    String(r.id) === edit.dataset.adminEdit
                );

                if (row) {
                    guard(() => openEditor(row, true));
                }
            }

            if (remove) {
                const row = rows.find(r =>
                    String(r.id) === remove.dataset.adminDelete
                );

                if (!row) return;

                const warning = defaults.includes(row.category)
                    ? ' Pemesanan baru untuk kategori akun ini tidak tersedia sampai tarif dipulihkan.'
                    : '';

                ask(
                    `Hapus tarif ${row.label}?` +
                    warning +
                    (dirty
                        ? ' Perubahan formulir yang belum disimpan akan dibuang.'
                        : ''),
                    async () => {
                        if (busy || !ready) return;

                        busy = true;
                        syncButton();

                        try {
                            if (demo) {
                                rows = rows.filter(r =>
                                    String(r.id) !== String(row.id)
                                );
                            } else {
                                await api(
                                    'admin/tarif/' +
                                    encodeURIComponent(row.id),
                                    { method: 'DELETE' }
                                );
                            }

                            dirty = false;

                            toast(demo
                                ? 'Tarif contoh berhasil dihapus.'
                                : 'Tarif berhasil dihapus.'
                            );

                            await load();

                        } catch (failure) {
                            toast(failure.message);

                        } finally {
                            busy = false;
                            syncButton();
                        }
                    }
                );
            }
        }
    );

    // TOMBOL TAMBAH
    $('[data-admin-create]')?.addEventListener(
        'click',
        () => guard(() => openEditor(null, true))
    );

    // BATAL
    $('[data-admin-cancel]')?.addEventListener(
        'click',
        () => guard(() => openEditor())
    );

    // RELOAD
    $('[data-admin-reload]')?.addEventListener(
        'click',
        () => guard(() => {
            dirty = false;
            load();
        })
    );

    // PENCARIAN
    $('[data-admin-status]').disabled = true;

    $('[data-admin-query]').addEventListener(
        'input',
        () => {
            page = 1;
            renderTable();
        }
    );

    // PAGINATION
    $('[data-admin-prev]').addEventListener(
        'click',
        () => {
            page--;
            renderTable();
        }
    );

    $('[data-admin-next]').addEventListener(
        'click',
        () => {
            page++;
            renderTable();
        }
    );

    // EXPORT CSV
    $('[data-admin-export]').addEventListener(
        'click',
        () => {
            const csv = [
                ['Kategori', 'Nominal'],
                ...filtered.map(row => [
                    row.label,
                    row.nominal
                ])
            ].map(row =>
                row.map(value =>
                    '"' +
                    String(value)
                        .replace(/^[=+@-]/, "'$&")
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
            link.download = 'smartstop-tarif.csv';
            link.click();

            setTimeout(
                () => URL.revokeObjectURL(url),
                1000
            );
        }
    );

    // PENGAMAN PERUBAHAN
    form.addEventListener('input', () => {
        dirty = true;
    });

    window.addEventListener('beforeunload', event => {
        if (dirty) {
            event.preventDefault();
            event.returnValue = '';
        }
    });

    document.querySelectorAll(
        '.admin-navigation a,.admin-brand'
    ).forEach(link => {
        link.addEventListener('click', event => {
            if (dirty) {
                event.preventDefault();

                guard(() => {
                    dirty = false;
                    location.href = link.href;
                });
            }
        });
    });

    openEditor();
    load();
}