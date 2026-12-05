import { api, context, escapeHtml as e, money, toast, errorBox } from '../lib/http.js';
import { openDialog, closeDialog } from './site.js';
import { initFareAdmin } from './admin-fares.js';
import {
    initPurchaseAdmin,
    initPurchaseSummary
} from './admin-purchases.js';

const field = (name, label, type = 'text', options = null, required = true) => ({
    name, label, type, options, required
});

const schemas = {
    halte: {
        key: 'stops',
        columns: [
            ['id', 'Kode'],
            ['name', 'Nama halte'],
            ['type', 'Jenis'],
            ['area', 'Wilayah'],
            ['verified', 'Verifikasi']
        ],
        fields: [
            field('id', 'Kode halte'),
            field('name', 'Nama halte'),
            field('type', 'Jenis lokasi', 'select', ['Terminal bus', 'Halte portabel']),
            field('area', 'Wilayah', 'select', ['Banyumas', 'Purbalingga']),
            field('address', 'Alamat / petunjuk naik', 'textarea', null, false),
            field('lat', 'Latitude', 'number', null, false),
            field('lng', 'Longitude', 'number', null, false),
            field('facilities', 'Fasilitas (pisahkan dengan koma)', 'textarea', null, false),
            field('photo_url', 'URL HTTPS foto halte', 'url', null, false),
            field('verified', 'Koordinat dan fasilitas sudah diperiksa', 'checkbox', null, false)
        ]
    },

    rute: {
        key: 'routes',
        columns: [
            ['id', 'Kode'],
            ['name', 'Nama rute'],
            ['direction', 'Arah'],
            ['status', 'Status']
        ],
        fields: [
            field('id', 'Kode rute'),
            field('name', 'Nama rute'),
            field('area', 'Wilayah'),
            field('direction', 'Arah', 'select', ['Pergi', 'Pulang']),
            field('duration', 'Durasi (menit)', 'number', null, false),
            field('status', 'Status', 'select', ['Draf', 'Aktif']),
            field('stopIds', 'Urutan halte', 'stops')
        ]
    },

    kendaraan: {
        key: 'vehicles',
        columns: [
            ['id', 'Kode'],
            ['name', 'Nama armada'],
            ['plate_number', 'Nomor polisi'],
            ['capacity', 'Kapasitas'],
            ['status', 'Status']
        ],
        fields: [
            field('id', 'Kode armada'),
            field('name', 'Nama armada'),
            field('plate_number', 'Nomor polisi'),
            field('capacity', 'Kapasitas', 'number'),
            field('status', 'Status', 'select', [
                'Tersedia', 'Beroperasi', 'Perawatan'
            ])
        ]
    },

    jadwal: {
        key: 'schedules',
        columns: [
            ['id', 'Kode'],
            ['route_name', 'Rute'],
            ['vehicle_name', 'Bus'],
            ['driver_name', 'Supir'],
            ['departure_time', 'Berangkat'],
            ['status', 'Status']
        ],
        fields: [
            field('id', 'Kode jadwal'),
            field('route_id', 'Rute perjalanan', 'lookup', 'rute'),
            field('vehicle_id', 'Armada', 'lookup', 'kendaraan'),
            field('driver_id', 'Supir', 'lookup', 'akun'),
            field('departure_time', 'Berangkat (WIB)', 'time'),
            field('arrival_time', 'Tiba (WIB)', 'time'),
            field('days', 'Hari layanan', 'days'),
            field('status', 'Status', 'select', ['Draf', 'Aktif'])
        ]
    },

    informasi: {
        key: 'information',
        columns: [
            ['id', 'Kode'],
            ['title', 'Judul informasi'],
            ['category', 'Kategori'],
            ['status', 'Status']
        ],
        fields: [
            field('id', 'Kode informasi'),
            field('title', 'Judul informasi'),
            field('category', 'Kategori', 'select', [
                'Pengumuman',
                'Perubahan Jadwal',
                'Perubahan Rute',
                'Gangguan Layanan'
            ]),
            field('content', 'Isi informasi', 'textarea'),
            field('status', 'Status', 'select', [
                'Draf', 'Dipublikasikan'
            ])
        ]
    },

    akun: {
        key: 'users',
        columns: [
            ['id', 'ID'],
            ['name', 'Nama'],
            ['email', 'Email'],
            ['role', 'Peran'],
            ['category', 'Kategori'],
            ['registration_category', 'Akun pendaftaran'],
            ['email_verified_at', 'Email terverifikasi'],
            ['status', 'Status']
        ],
        fields: [
            field('name', 'Nama lengkap'),
            field('email', 'Email', 'email'),
            field('phone', 'WhatsApp', 'tel', null, false),
            field('password', 'Kata sandi awal', 'password')
        ]
    },

    tarif: {
        key: 'fares',
        columns: [
            ['category', 'Kategori'],
            ['nominal', 'Tarif']
        ],
        fields: [
            field('category', 'Kategori', 'select', [
                'umum', 'pelajar', 'mahasiswa'
            ]),
            field('nominal', 'Tarif per perjalanan', 'number')
        ]
    },

    masukan: {
        key: 'feedback',
        columns: [
            ['sender_name', 'Pengirim'],
            ['subject', 'Judul'],
            ['category', 'Kategori'],
            ['status', 'Status']
        ],
        fields: [
            field('status', 'Status penanganan', 'select', [
                'Baru', 'Diproses'
            ]),
            field('response', 'Tanggapan admin', 'textarea', null, false)
        ]
    },

    verifikasi: {
        key: 'verification',
        columns: [
            ['name', 'Nama penumpang'],
            ['institution', 'Institusi'],
            ['category', 'Kategori'],
            ['status', 'Status']
        ],
        fields: [
            field('status', 'Hasil pemeriksaan', 'select', [
                '', 'Disetujui', 'Ditolak'
            ]),
            field('admin_note', 'Catatan pemeriksaan', 'textarea', null, false)
        ]
    }
};


export function initAdmin() {

    if (document.body.dataset.page !== 'admin') return;

    const module = context.module;
    const demo = context.adminDemo;
    const schema = schemas[module];
    const form = document.querySelector('[data-admin-form]');

    let rows = [];
    let lookups = {};
    let filtered = [];
    let page = 1;
    let current = null;
    let dirty = false;
    let confirmAction = null;

    const data = structuredClone(context.adminFixtures || {});

    data.users ||= [
        {
            id: 1,
            name: 'Supir Contoh',
            email: 'supir@example.test',
            phone: '',
            role: 'sopir',
            category: 'umum',
            status: 'aktif'
        },
        {
            id: 2,
            name: 'Penumpang Contoh',
            email: 'penumpang@example.test',
            phone: '',
            role: 'penumpang',
            category: 'umum',
            status: 'aktif'
        }
    ];

    data.vehicles ||= (context.transit?.fleet || []).map(bus => ({
        id: bus.code,
        name: 'Bus ' + bus.number,
        plate_number: bus.plate,
        capacity: bus.capacity,
        status: 'Tersedia'
    }));

    data.fares ||= Object.entries(
        context.transit?.fares || {}
    ).map(([category, nominal]) => ({
        category, nominal
    }));

    data.verification ||= [];


    // ========================================
    // IDENTITAS DATA
    // Tarif menggunakan kategori, bukan ID.
    // ========================================

    const rowId = row =>
        module === 'tarif'
            ? row.category
            : (row.id ?? row.category);


    // ========================================
    // DIALOG KONFIRMASI
    // ========================================

    function ask(message, action) {
        const dialog = document.getElementById('admin-confirm-dialog');

        dialog.querySelector(
            '[data-confirm-message]'
        ).textContent = message;

        confirmAction = action;

        openDialog(dialog);
    }

    document.querySelector(
        '[data-confirm-action]'
    ).addEventListener('click', () => {

        const action = confirmAction;

        confirmAction = null;

        closeDialog(
            document.getElementById('admin-confirm-dialog')
        );

        action?.();
    });


    // ========================================
    // NAVIGASI
    // ========================================

    const menuButton = document.querySelector('[data-admin-menu]');

    function setMenu(open) {
        document.querySelector('.admin-shell')
            .classList.toggle('native-menu-open', open);

        menuButton.setAttribute(
            'aria-expanded', String(open)
        );

        menuButton.setAttribute(
            'aria-label',
            open ? 'Tutup menu admin' : 'Buka menu admin'
        );

        menuButton.textContent = open ? '×' : '☰';
    }

    menuButton.addEventListener('click', () => {
        setMenu(
            !document.querySelector('.admin-shell')
                .classList.contains('native-menu-open')
        );
    });

    document.addEventListener('keydown', event => {
        if (
            event.key === 'Escape' &&
            document.querySelector('.admin-shell')
                .classList.contains('native-menu-open')
        ) {
            setMenu(false);
            menuButton.focus();
        }
    });

if (module === 'riwayat-pembelian') {
    initPurchaseAdmin({
        demo,
        ask
    });

    return;
}

if (module === 'tarif') {
    initFareAdmin({
        demo,
        ask,
        initialRows: data.fares
    });

    return;
}
    // Tarif sekarang memiliki akses CRUD.
    const reviewOnly = ['masukan', 'verifikasi'].includes(module);

    const nouns = {
        halte: 'titik singgah',
        rute: 'rute',
        kendaraan: 'armada',
        jadwal: 'jadwal',
        informasi: 'informasi layanan',
        akun: 'akun',
        tarif: 'tarif',
        masukan: 'masukan',
        verifikasi: 'pengajuan pendidikan'
    };

    function setDirty(value) {
        dirty = value;
    }

    addEventListener('beforeunload', event => {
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

                ask(
                    'Perubahan formulir belum disimpan. Tinggalkan halaman?',
                    () => {
                        dirty = false;
                        location.href = link.href;
                    }
                );
            }
        });
    });


    // ========================================
    // FORMAT DATA
    // ========================================

    const value = (row, key) =>
        key === 'nominal'
            ? money(row[key])
            : key === 'email_verified_at'
                ? (row[key] ? 'Sudah' : 'Belum')
            : key === 'verified'
                ? (row[key] ? 'Diverifikasi' : 'Belum diverifikasi')
                : row[key] ??
                    (
                        key === 'sender_name'
                            ? row.sender
                            : key === 'subject'
                                ? row.message
                                : key === 'name'
                                    ? row.user_name
                                    : ''
                    ) ?? '—';


    function stats(items) {
        document.querySelector(
            '[data-admin-stats]'
        ).innerHTML = items.map(([label, number, note]) => `
            <article class="native-admin-stat">
                <span>${e(label)}</span>
                <strong>${e(number)}</strong>
                <p>${e(note || '')}</p>
            </article>
        `).join('');
    }


    // ========================================
    // AMBIL DATA SERVER
    // ========================================

    async function dataset(name) {
        if (demo) {
            const key = schemas[name]?.key;
            return structuredClone(data[key] || []);
        }

        return await api('admin/' + name);
    }


    async function load() {

        const error = document.querySelector('[data-admin-error]');

        error.hidden = true;

        try {

            // DASHBOARD

            if (module === 'dashboard') {

                let dashboard;

                if (demo) {
                    dashboard = {
                        statistics: {
                            total_routes: data.routes?.length || 0,
                            total_stops: data.stops?.length || 0,
                            total_schedules: data.schedules?.length || 0,
                            new_feedback: data.feedback?.filter(
                                row => row.status === 'Baru'
                            ).length || 0
                        },

                        recent_feedback: (data.feedback || []).map(row => ({
                            ...row,
                            sender_name: row.sender,
                            subject: row.message
                        })),

                        recent_schedules: data.schedules || []
                    };

                } else {
                    dashboard = await api('admin/dashboard');
                }

                const s = dashboard.statistics;

                stats([
                    ['Rute tersimpan', s.total_routes, 'Lintasan layanan'],
                    ['Titik singgah', s.total_stops, 'Lokasi terdaftar'],
                    ['Jadwal layanan', s.total_schedules, 'Penugasan armada'],
                    ['Masukan baru', s.new_feedback, 'Perlu ditanggapi']
                ]);

                document.querySelector(
                    '[data-dashboard-content]'
                ).innerHTML = `
                    <h3>Jadwal terbaru</h3>

                    <div class="native-dashboard-grid">

                        ${dashboard.recent_schedules.map(row => `
                            <article>
                                <span class="service-tag">
                                    ${e(row.status)}
                                </span>

                                <h3>${e(row.route_name || row.id)}</h3>

                                <p>
                                    ${e(row.vehicle_name || row.fleet || 'Armada belum ditentukan')}
                                </p>

                                <p>
                                    ${e(row.departure_time || row.departure || 'Belum diisi')} WIB
                                </p>
                            </article>
                        `).join('') || '<p>Belum ada jadwal.</p>'}

                    </div>

                    <h3>Masukan warga</h3>

                    <div class="native-dashboard-grid">

                        ${dashboard.recent_feedback.map(row => `
                            <article>
                                <h3>${e(row.sender_name)}</h3>

                                <p>${e(row.subject)}</p>

                                <span class="service-tag">
                                    ${e(row.status)}
                                </span>
                            </article>
                        `).join('') || '<p>Belum ada masukan.</p>'}

                    </div>
                `;

                              initPurchaseSummary({ demo });

                return;
            }


            // DATA MODUL ADMIN

            rows = await dataset(module);

            if (module === 'jadwal' || module === 'rute') {

                const names = module === 'jadwal'
                    ? ['rute', 'kendaraan', 'akun']
                    : ['halte'];

                const values = await Promise.all(
                    names.map(dataset)
                );

                names.forEach((name, index) => {
                    lookups[name] = values[index];
                });
            }


            // STATISTIK TARIF

            if (module === 'tarif') {

                const findNominal = category => {
                    const fare = rows.find(
                        row => row.category === category
                    );

                    return fare
                        ? money(fare.nominal)
                        : 'Belum tersedia';
                };

                stats([
                    ['Total tarif', rows.length, demo ? 'Data contoh' : 'Data server'],
                    ['Tarif umum', findNominal('umum'), 'Per perjalanan'],
                    ['Tarif pelajar', findNominal('pelajar'), 'Per perjalanan'],
                    ['Tarif mahasiswa', findNominal('mahasiswa'), 'Per perjalanan']
                ]);

            } else {

                stats([
                    [
                        'Total data',
                        rows.length,
                        'Data ' + (demo ? 'contoh' : 'server')
                    ],
                    [
                        'Aktif / disetujui',
                        rows.filter(row => [
                            'Aktif',
                            'aktif',
                            'Disetujui',
                            'Dipublikasikan',
                            'Tersedia'
                        ].includes(row.status)).length,
                        'Status layanan'
                    ],
                    [
                        'Draf / menunggu',
                        rows.filter(row => [
                            'Draf',
                            'Menunggu',
                            'menunggu_verifikasi'
                        ].includes(row.status)).length,
                        'Perlu diperiksa'
                    ],
                    [
                        'Cakupan',
                        'Purwokerto',
                        'Banyumas–Purbalingga'
                    ]
                ]);
            }


            // FILTER STATUS

            const status = document.querySelector('[data-admin-status]');
            const previous = status.value;

            status.innerHTML =
                '<option value="">Semua status</option>' +
                [...new Set(
                    rows.map(row => row.status).filter(Boolean)
                )].map(item => `
                    <option value="${e(item)}">
                        ${e(item)}
                    </option>
                `).join('');

            status.value = previous;

            renderTable();

            if (!current) edit(null);

        } catch (failure) {

            error.hidden = false;

            errorBox(error, failure.message, load);

            if (failure.status === 401) {
                const link = document.createElement('a');

                link.href = '/admin/masuk';
                link.textContent = 'Masuk kembali';

                error.append(link);
            }
        }
    }


    // ========================================
    // RENDER TABEL
    // ========================================

    function renderTable() {

        const query = document.querySelector(
            '[data-admin-query]'
        ).value.trim().toLocaleLowerCase('id');

        const status = document.querySelector(
            '[data-admin-status]'
        ).value;

        filtered = rows.filter(row =>
            (!status || row.status === status) &&
            Object.values(row)
                .filter(value => typeof value !== 'object')
                .join(' ')
                .toLocaleLowerCase('id')
                .includes(query)
        );

        const totalPages = Math.max(
            1,
            Math.ceil(filtered.length / 10)
        );

        page = Math.min(page, totalPages);

        const subset = filtered.slice(
            (page - 1) * 10,
            page * 10
        );

        document.querySelector(
            '[data-admin-thead]'
        ).innerHTML =
            '<tr>' +
            schema.columns.map(([, label]) => `
                <th scope="col">${e(label)}</th>
            `).join('') +
            '<th scope="col">Aksi</th></tr>';


        document.querySelector(
            '[data-admin-tbody]'
        ).innerHTML = subset.length

            ? subset.map(row => `
                <tr>

                    ${schema.columns.map(([key]) => `
                        <td>
                            ${key === 'status'
                                ? `<span class="service-tag">${e(value(row, key))}</span>`
                                : e(value(row, key))
                            }
                        </td>
                    `).join('')}

                    <td>

                        <button
                            class="service-text-button"
                            type="button"
                            data-admin-edit="${e(rowId(row))}"
                        >
                            ${['verifikasi', 'masukan'].includes(module)
                                ? 'Tinjau'
                                : 'Ubah'
                            }
                        </button>

                        ${!['masukan', 'verifikasi'].includes(module)
                            ? `
                                <button
                                    class="service-text-button danger"
                                    type="button"
                                    data-admin-delete="${e(rowId(row))}"
                                >
                                    Hapus
                                </button>
                            `
                            : ''
                        }
                        ${module === 'akun' && !demo && row.role === 'penumpang' && !row.email_verified_at && ['aktif','menunggu_verifikasi'].includes(row.status)
                            ? `<button class="service-text-button" type="button" data-verify-email="${e(row.id)}">Verifikasi email</button>` : ''}

                    </td>
                </tr>
            `).join('')

            : `
                <tr>
                    <td
                        colspan="${schema.columns.length + 1}"
                        class="native-table-empty"
                    >
                        Belum ada data yang sesuai.
                    </td>
                </tr>
            `;

        document.querySelector(
            '[data-admin-result-count]'
        ).textContent =
            `Menampilkan ${subset.length} dari ${filtered.length} data`;

        document.querySelector(
            '[data-admin-page-label]'
        ).textContent =
            'Halaman ' + page + ' / ' + totalPages;

        document.querySelector(
            '[data-admin-prev]'
        ).disabled = page <= 1;

        document.querySelector(
            '[data-admin-next]'
        ).disabled = page >= totalPages;
    }


    // ========================================
    // FORM INPUT
    // ========================================

    function inputFor(field, record) {

        const value = record?.[field.name] ?? '';
        const required = field.required ? 'required' : '';

        const readOnly = Boolean(
            record && (
                field.name === 'id' ||
                field.name === 'category' && module === 'tarif' ||
                field.name === 'email' && module === 'akun'
            )
        );


        if (field.type === 'checkbox') {

            return `
                <label class="native-check">

                    <input
                        type="checkbox"
                        name="${field.name}"
                        ${value ? 'checked' : ''}
                    >

                    ${e(field.label)}

                </label>
            `;
        }


        if (field.type === 'stops') {

            return `
                <div class="native-ordered-stops">

                    <h3>Urutan titik singgah</h3>

                    <div data-ordered-stops></div>

                    <button
                        class="admin-button secondary"
                        type="button"
                        data-add-stop
                    >
                        Tambah halte
                    </button>

                    <p class="ticket-helper">
                        Minimal dua halte berbeda.
                        Gunakan tombol naik / turun untuk mengubah urutan.
                    </p>

                </div>
            `;
        }


        if (field.type === 'days') {

            return `
                <fieldset class="native-days">

                    <legend>${e(field.label)}</legend>

                    ${[
                        'Senin',
                        'Selasa',
                        'Rabu',
                        'Kamis',
                        'Jumat',
                        'Sabtu',
                        'Minggu'
                    ].map(day => `
                        <label>
                            <input
                                type="checkbox"
                                name="days"
                                value="${day}"
                                ${record?.days?.includes(day) ? 'checked' : ''}
                            >
                            ${day}
                        </label>
                    `).join('')}

                </fieldset>
            `;
        }


        if (field.type === 'textarea') {

            return `
                <label class="native-full-width">

                    ${e(field.label)}

                    <textarea
                        name="${field.name}"
                        rows="5"
                        maxlength="${module === 'informasi' ? 10000 : 5000}"
                        ${required}
                    >${e(value)}</textarea>

                </label>
            `;
        }


        if (
            field.type === 'select' ||
            field.type === 'lookup'
        ) {

            let options = field.type === 'lookup'

                ? (lookups[field.options] || [])
                    .filter(row =>
                        field.options !== 'akun' ||
                        row.role === 'sopir'
                    )
                    .map(row => [row.id, row.name])

                : field.options.map(option => [option, option]);


            // Saat menambah tarif, tampilkan kategori
            // yang belum tersedia di database.

            if (
                module === 'tarif' &&
                field.name === 'category' &&
                !record
            ) {
                options = options.filter(([category]) =>
                    !rows.some(row => row.category === category)
                );
            }


            return `
                <label>

                    ${e(field.label)}

                    <span class="native-select">

                        <select
                            name="${field.name}"
                            ${required}
                            ${readOnly ? 'disabled' : ''}
                        >

                            ${field.type === 'lookup'
                                ? `<option value="">Pilih ${e(field.label)}</option>`
                                : ''
                            }

                            ${options.length === 0
                                ? '<option value="">Tidak ada kategori tersedia</option>'
                                : ''
                            }

                            ${options.map(([id, label]) => `
                                <option
                                    value="${e(id)}"
                                    ${String(value) === String(id) ? 'selected' : ''}
                                >
                                    ${e(label || 'Pilih hasil pemeriksaan')}
                                </option>
                            `).join('')}

                        </select>

                        <span aria-hidden="true">⌄</span>

                    </span>

                </label>
            `;
        }


        if (field.type === 'password' && record) {
            return '';
        }


        const constraints =
            field.type === 'number'
                ? (
                    module === 'tarif'
                        ? 'step="1" min="0" max="1000000"'
                        : 'step="any"'
                )
                : field.type === 'password'
                    ? 'minlength="8" maxlength="72" autocomplete="new-password"'
                    : 'maxlength="150"';


        return `
            <label>

                ${e(field.label)}

                <input
                    name="${field.name}"
                    type="${field.type}"
                    value="${e(value)}"
                    ${required}
                    ${readOnly ? 'readonly' : ''}
                    ${constraints}
                >

            </label>
        `;
    }


    // ========================================
    // URUTAN HALTE
    // ========================================

    let ordered = [];

    function paintStops() {

        const target = form.querySelector(
            '[data-ordered-stops]'
        );

        if (!target) return;

        target.innerHTML = ordered.map((id, index) => `

            <div class="native-stop-order">

                <span>${index + 1}</span>

                <select
                    data-stop-order="${index}"
                    required
                >
                    <option value="">Pilih halte</option>

                    ${(lookups.halte || []).map(stop => `
                        <option
                            value="${e(stop.id)}"
                            ${stop.id === id ? 'selected' : ''}
                        >
                            ${e(stop.name)}
                        </option>
                    `).join('')}
                </select>

                <button
                    type="button"
                    data-move-stop="${index}"
                    data-delta="-1"
                    aria-label="Naikkan halte ${index + 1}"
                    ${index === 0 ? 'disabled' : ''}
                >
                    ↑
                </button>

                <button
                    type="button"
                    data-move-stop="${index}"
                    data-delta="1"
                    aria-label="Turunkan halte ${index + 1}"
                    ${index === ordered.length - 1 ? 'disabled' : ''}
                >
                    ↓
                </button>

                <button
                    type="button"
                    data-remove-stop="${index}"
                    aria-label="Hapus halte ${index + 1}"
                >
                    ×
                </button>

            </div>

        `).join('');
    }


    // ========================================
    // EDIT / TAMBAH DATA
    // ========================================

    function edit(record, scroll = false) {

        const apply = () => {

            current = record;
            dirty = false;

            form.hidden = reviewOnly && !record;

            document.querySelector(
                '[data-admin-editor-title]'
            ).textContent = record

                ? (
                    module === 'verifikasi'
                        ? 'Tinjau pengajuan pendidikan'
                        : module === 'masukan'
                            ? 'Tanggapi masukan'
                            : 'Ubah ' + nouns[module]
                )

                : reviewOnly
                    ? 'Pilih data untuk ditinjau'
                    : 'Tambah ' + (
                        module === 'akun'
                            ? 'akun supir'
                            : nouns[module]
                    );


            document.querySelector(
                '[data-admin-fields]'
            ).innerHTML = schema.fields.map(field =>
                inputFor(
                    field,
                    record || (
                        module === 'halte'
                            ? {
                                id: 'HLT-' +
                                    [...crypto.getRandomValues(
                                        new Uint8Array(8)
                                    )].map(n =>
                                        (n % 36).toString(36)
                                    ).join('').toUpperCase()
                            }
                            : null
                    )
                )
            ).join('');


            ordered = [...(record?.stopIds || ['', ''])];

            paintStops();

            document.querySelector(
                '[data-admin-form-error]'
            ).textContent = '';

            const saveButton = document.querySelector(
                '[data-admin-save]'
            );

            saveButton.textContent = demo
                ? 'Simpan contoh'
                : 'Simpan perubahan';

            saveButton.disabled =
                (reviewOnly && !record) ||
                (module === 'verifikasi' && record?.status !== 'Menunggu') ||
                (module === 'tarif' && !record && rows.length >= 3);


            const preview = document.querySelector(
                '[data-admin-preview]'
            );

            preview.innerHTML = record

                ? `
                    <dl class="native-detail-list">

                        ${Object.entries(record)
                            .filter(([key, value]) =>
                                ![
                                    'document_data',
                                    'password',
                                    'password_hash',
                                    'stopIds'
                                ].includes(key) &&
                                value != null &&
                                typeof value !== 'object'
                            )
                            .map(([key, value]) => `
                                <div>
                                    <dt>${e(key.replaceAll('_', ' '))}</dt>
                                    <dd>${e(value)}</dd>
                                </div>
                            `).join('')
                        }

                    </dl>
                `

                : `
                    <p class="service-description">
                        ${reviewOnly
                            ? 'Pilih data pada tabel untuk melihat rincian dan memperbaruinya.'
                            : 'Isi formulir untuk membuat data baru.'
                        }
                    </p>
                `;


            if (
                module === 'tarif' &&
                !record &&
                rows.length >= 3
            ) {
                preview.innerHTML = `
                    <p class="service-description">
                        Semua kategori tarif sudah tersedia.
                        Pilih tombol Ubah untuk memperbarui nominal,
                        atau hapus salah satu kategori sebelum
                        menambahkannya kembali.
                    </p>
                `;
            }


            if (record && module === 'verifikasi') {

                if (!demo) {
                    const previewUrl='/api/admin/verifikasi/'+encodeURIComponent(record.id)+'/pratinjau';
                    const isPhoto=['image/jpeg','image/png'].includes(record.document_mime);
                    preview.insertAdjacentHTML('afterbegin', `<section class="admin-card-document"><h3>Kartu pelajar / mahasiswa</h3>${isPhoto ? `<a href="${previewUrl}" target="_blank" rel="noopener"><img src="${previewUrl}" alt="Kartu pendidikan yang diunggah pengguna" class="admin-student-card-photo"></a><p data-document-hint>Memuat foto kartu…</p>` : '<p>Dokumen kartu berformat PDF.</p>'}<a class="admin-button secondary" href="${previewUrl}" target="_blank" rel="noopener">${isPhoto ? 'Lihat foto ukuran penuh' : 'Lihat kartu (PDF)'}</a></section>`);
                    const photo=preview.querySelector('.admin-student-card-photo');
                    if(photo) {
                        const hint=preview.querySelector('[data-document-hint]');
                        photo.addEventListener('load',()=>{hint.hidden=true;},{once:true});
                        photo.addEventListener('error',()=>{photo.hidden=true;hint.textContent='Foto belum dapat dimuat. Coba muat ulang atau unduh dokumen privat.';},{once:true});
                        if(photo.complete && photo.naturalWidth > 0)hint.hidden=true;
                    }
                    preview.insertAdjacentHTML('afterbegin', `
                        <a
                            class="admin-button secondary"
                            href="/api/admin/verifikasi/${encodeURIComponent(record.id)}/dokumen"
                            target="_blank"
                            rel="noopener"
                        >
                            Unduh kartu
                        </a>
                    `);
                }

                if (record.status === 'Disetujui') {

                    preview.insertAdjacentHTML('beforeend', `
                        <label>
                            Alasan pencabutan

                            <textarea
                                data-revoke-reason
                                maxlength="1000"
                                rows="3"
                            ></textarea>
                        </label>

                        <button
                            type="button"
                            class="admin-button secondary"
                            data-revoke
                        >
                            Pertimbangkan pencabutan
                        </button>
                    `);
                }
            }


            if (scroll) {

                document.getElementById(
                    'admin-editor'
                ).scrollIntoView({

                    block: 'start',

                    behavior: matchMedia(
                        '(prefers-reduced-motion: reduce)'
                    ).matches
                        ? 'instant'
                        : 'smooth'

                });
            }
        };


        if (dirty) {
            ask(
                'Buang perubahan formulir yang belum disimpan?',
                apply
            );
        } else {
            apply();
        }
    }


    // ========================================
    // EVENT FORM
    // ========================================

    form?.addEventListener('input', () => {
        setDirty(true);
    });

    form?.addEventListener('change', event => {

        setDirty(true);

        const select = event.target.closest(
            '[data-stop-order]'
        );

        if (select) {
            ordered[
                Number(select.dataset.stopOrder)
            ] = select.value;
        }
    });


    form?.addEventListener('click', event => {

        const add = event.target.closest('[data-add-stop]');
        const move = event.target.closest('[data-move-stop]');
        const remove = event.target.closest('[data-remove-stop]');

        if (add) {
            ordered.push('');
            paintStops();
            dirty = true;
        }

        if (move) {
            const at = Number(move.dataset.moveStop);
            const next = at + Number(move.dataset.delta);

            [ordered[at], ordered[next]] =
                [ordered[next], ordered[at]];

            paintStops();
            dirty = true;
        }

        if (remove) {

            ordered.splice(
                Number(remove.dataset.removeStop),
                1
            );

            paintStops();
            dirty = true;
        }
    });


    // ========================================
    // SIMPAN DATA KE SERVER
    // CREATE DAN UPDATE
    // ========================================

    form?.addEventListener('submit', async event => {

        event.preventDefault();

        const button = document.querySelector('[data-admin-save]');
        const error = document.querySelector('[data-admin-form-error]');

        if (button.disabled) return;

        button.disabled = true;
        error.textContent = '';

        try {

            const values = new FormData(form);
            const body = Object.fromEntries(values);


            if (module === 'halte') {

                body.facilities = String(
                    body.facilities || ''
                ).split(',').map(
                    s => s.trim()
                ).filter(Boolean);
            }


            schema.fields
                .filter(field => field.type === 'checkbox')
                .forEach(field => {
                    body[field.name] = values.has(field.name);
                });


            if (module === 'jadwal') {

                body.days = values.getAll('days');
                body.driver_id = Number(body.driver_id);
            }


            if (module === 'rute') {

                body.stopIds = ordered;

                if (
                    ordered.length < 2 ||
                    ordered.some(id => !id) ||
                    new Set(ordered).size !== ordered.length
                ) {
                    throw new Error(
                        'Pilih minimal dua halte berbeda dalam urutan yang benar.'
                    );
                }
            }


            if (module === 'akun' && !current) {
                body.role = 'sopir';
            }


            // VALIDASI TARIF

            if (module === 'tarif') {

                if (
                    String(body.nominal ?? '').trim() === ''
                ) {
                    throw new Error(
                        'Nominal tarif wajib diisi.'
                    );
                }

                body.nominal = Number(body.nominal);

                if (
                    !Number.isInteger(body.nominal) ||
                    body.nominal < 0 ||
                    body.nominal > 1000000
                ) {
                    throw new Error(
                        'Nominal tarif harus bilangan bulat antara 0 dan 1.000.000.'
                    );
                }

                if (current) {
                    body.category = current.category;
                }

                if (
                    !['umum', 'pelajar', 'mahasiswa'].includes(
                        body.category
                    )
                ) {
                    throw new Error(
                        'Kategori tarif tidak valid atau tidak tersedia.'
                    );
                }

                if (
                    !current &&
                    rows.some(
                        row => row.category === body.category
                    )
                ) {
                    throw new Error(
                        'Tarif kategori tersebut sudah tersedia.'
                    );
                }
            }


            let endpoint =
                'admin/' + module +
                (
                    current
                        ? '/' + encodeURIComponent(rowId(current))
                        : ''
                );

            const method = current ? 'PUT' : 'POST';


            if (module === 'masukan') {

                endpoint += '/' + (
                    body.response?.trim()
                        ? 'tanggapan'
                        : 'status'
                );

                body.status ||= current.status;
            }

            if (module === 'verifikasi') {
                endpoint += '/review';
            }


            if (demo) {

                const key = schema.key;

                const record = {
                    ...current,
                    ...body,
                    id: current?.id ||
                        body.id ||
                        'DEMO-' + Date.now().toString(36).toUpperCase()
                };

                if (module === 'tarif') {

                    record.category =
                        current?.category ?? body.category;
                }

                if (
                    module === 'masukan' &&
                    body.response?.trim()
                ) {
                    record.status = 'Ditanggapi';
                }

                if (current) {

                    data[key] = rows.map(row =>
                        rowId(row) === rowId(current)
                            ? record
                            : row
                    );

                } else {
                    data[key] = [...rows, record];
                }

            } else {

                await api(endpoint, {
                    method,
                    body
                });
            }


            dirty = false;
            current = null;

            toast(
                demo
                    ? 'Perubahan contoh tersimpan sementara.'
                    : 'Perubahan berhasil disimpan di server.'
            );

            await load();

        } catch (failure) {

            error.textContent = failure.message;

        } finally {

            button.disabled =
                (reviewOnly && !current) ||
                (module === 'verifikasi' && current?.status !== 'Menunggu') ||
                (module === 'tarif' && !current && rows.length >= 3);
        }
    });


    // ========================================
    // TOMBOL UBAH DAN HAPUS
    // ========================================

    document.querySelector(
        '[data-admin-tbody]'
    )?.addEventListener('click', event => {

        const verifyButton=event.target.closest('[data-verify-email]');
        if(verifyButton) {
            const row=rows.find(item=>String(item.id)===verifyButton.dataset.verifyEmail);
            if(!row)return;
            let dialog=document.getElementById('admin-email-verification');
            if(!dialog) {
                dialog=document.createElement('dialog');dialog.id='admin-email-verification';dialog.className='picker-dialog';
                dialog.setAttribute('aria-labelledby','admin-email-title');
                dialog.innerHTML='<div class="picker-header"><div><h2 id="admin-email-title">Verifikasi email oleh admin</h2><p data-email-account></p></div></div><form style="padding:24px"><p>Pastikan identitas pemilik akun sudah diperiksa. Persetujuan kartu pelajar dilakukan terpisah di menu Verifikasi Pendidikan.</p><label class="ticket-field"><span>Alasan verifikasi manual (minimal 10 karakter)</span><textarea name="reason" required minlength="10" maxlength="1000" rows="3"></textarea></label><p role="status" data-email-error></p><div class="native-confirm-actions"><button type="button" class="admin-button secondary" data-email-cancel>Batal</button><button type="submit" class="admin-button">Konfirmasi verifikasi email</button></div></form>';
                document.body.append(dialog);
                dialog.querySelector('[data-email-cancel]').addEventListener('click',()=>closeDialog(dialog));
                dialog.querySelector('form').addEventListener('submit',async event=>{
                    event.preventDefault();const button=dialog.querySelector('[type=submit]');if(button.disabled)return;
                    button.disabled=true;const error=dialog.querySelector('[data-email-error]');error.textContent='Menyimpan…';
                    try {const result=await api('admin/akun/'+encodeURIComponent(dialog.dataset.account)+'/verifikasi-email',{method:'POST',body:{reason:dialog.querySelector('[name=reason]').value}});closeDialog(dialog);await load();toast(result.message);}
                    catch(failure){error.textContent=failure.message;}finally{button.disabled=false;}
                });
            }
            dialog.dataset.account=row.id;dialog.querySelector('[data-email-account]').textContent=row.name+' · '+row.email;
            dialog.querySelector('form').reset();dialog.querySelector('[data-email-error]').textContent='';openDialog(dialog);return;
        }

        const editButton = event.target.closest(
            '[data-admin-edit]'
        );

        const removeButton = event.target.closest(
            '[data-admin-delete]'
        );


        if (editButton) {

            const row = rows.find(row =>
                String(rowId(row)) === editButton.dataset.adminEdit
            );

            if (row) edit(row, true);
        }


        if (removeButton) {

            const row = rows.find(row =>
                String(rowId(row)) === removeButton.dataset.adminDelete
            );

            if (!row) return;

            let warning =
                'Data yang masih dirujuk oleh data lain akan ditolak server.';

            if (module === 'akun') {

                warning =
                    'Dokumen, masukan, OTP, dan sesi milik akun ikut dihapus. ' +
                    warning;
            }

            if (module === 'tarif') {

                warning =
                    'Pemesanan baru untuk kategori ini tidak tersedia sampai ' +
                    'tarif ditambahkan kembali. Harga tiket lama tidak berubah.';
            }

            ask(

                'Hapus permanen ' +
                (row.name || row.title || rowId(row)) +
                ' (ID ' + rowId(row) + ')? ' +
                warning,

                async () => {

                    try {

                        if (demo) {

                            data[schema.key] = rows.filter(
                                item => rowId(item) !== rowId(row)
                            );

                        } else {

                            await api(
                                'admin/' + module + '/' +
                                encodeURIComponent(rowId(row)),
                                {
                                    method: 'DELETE'
                                }
                            );
                        }

                        current = null;
                        dirty = false;

                        await load();

                        toast(
                            demo
                                ? 'Data contoh dihapus dari pratinjau.'
                                : 'Data berhasil dihapus permanen dari database.'
                        );

                    } catch (failure) {

                        toast(failure.message);
                    }
                }
            );
        }
    });


    // ========================================
    // PENCABUTAN VERIFIKASI PENDIDIKAN
    // ========================================

    document.querySelector(
        '[data-admin-preview]'
    )?.addEventListener('click', event => {

        if (
            !event.target.closest('[data-revoke]') ||
            !current
        ) return;

        const reason = document.querySelector(
            '[data-revoke-reason]'
        ).value.trim();

        if (!reason) {

            toast('Isi alasan pencabutan.');
            return;
        }

        ask(

            'Cabut status pendidikan setelah hasil pemeriksaan dikonfirmasi?',

            async () => {

                try {

                    if (demo) {

                        data.verification = rows.map(row =>
                            row.id === current.id

                                ? {
                                    ...row,
                                    status: 'Dicabut',
                                    revoke_reason: reason
                                }

                                : row
                        );

                    } else {

                        await api(
                            'admin/verifikasi/' +
                            encodeURIComponent(current.id) +
                            '/revoke',
                            {
                                method: 'PUT',
                                body: {
                                    revoke_reason: reason
                                }
                            }
                        );
                    }

                    current = null;
                    dirty = false;

                    await load();

                    toast('Status berhasil diperbarui.');

                } catch (failure) {

                    toast(failure.message);
                }
            }
        );
    });


    // ========================================
    // TOMBOL DAN FILTER
    // ========================================

    document.querySelector(
        '[data-admin-create]'
    )?.addEventListener('click', () => {

        if (
            module === 'tarif' &&
            rows.length >= 3
        ) {
            toast(
                'Semua kategori tarif sudah tersedia. Gunakan tombol Ubah untuk memperbarui nominal.'
            );
            return;
        }

        edit(null, true);
    });


    document.querySelector(
        '[data-admin-cancel]'
    )?.addEventListener('click', () => {
        edit(null);
    });


    document.querySelector(
        '[data-admin-query]'
    )?.addEventListener('input', () => {

        page = 1;
        renderTable();
    });


    document.querySelector(
        '[data-admin-status]'
    )?.addEventListener('change', () => {

        page = 1;
        renderTable();
    });


    document.querySelector(
        '[data-admin-prev]'
    )?.addEventListener('click', () => {

        page--;
        renderTable();
    });


    document.querySelector(
        '[data-admin-next]'
    )?.addEventListener('click', () => {

        page++;
        renderTable();
    });


    document.querySelector(
        '[data-admin-reload]'
    )?.addEventListener('click', () => {

        if (dirty) {

            ask(
                'Muat ulang dan buang perubahan yang belum disimpan?',
                () => {

                    dirty = false;
                    current = null;

                    load();
                }
            );

        } else {

            current = null;
            load();
        }
    });


    // ========================================
    // EXPORT CSV
    // ========================================

    document.querySelector(
        '[data-admin-export]'
    )?.addEventListener('click', () => {

        const csv = [

            schema.columns.map(
                ([, label]) => label
            ),

            ...filtered.map(row =>
                schema.columns.map(
                    ([key]) => value(row, key)
                )
            )

        ].map(row =>

            row.map(value =>

                '"' +
                String(value ?? '')
                    .replaceAll('"', '""')
                    .replace(/^[=+@-]/, "'$&") +
                '"'

            ).join(',')

        ).join('\r\n');


        const url = URL.createObjectURL(

            new Blob(
                ['\ufeff' + csv],
                {
                    type: 'text/csv;charset=utf-8'
                }
            )
        );


        const link = document.createElement('a');

        link.href = url;
        link.download = 'smartstop-' + module + '.csv';

        link.click();

        setTimeout(
            () => URL.revokeObjectURL(url),
            1000
        );
    });


    load();
}
