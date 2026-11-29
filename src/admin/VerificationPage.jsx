import React, { useEffect, useState } from "react";

import {
    PageHeading,
    Panel,
    Field,
    Stats,
    Badge,
    DataTable,
    Search,
    Filter
} from "./ui.jsx";

const BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:5000/api"
).replace(/\/+$/, "");

const API = BASE_URL + "/admin/verifikasi";

const categories = {
    umum: "Umum",
    pelajar: "Pelajar",
    mahasiswa: "Mahasiswa"
};

async function request(path = "", method = "GET", body) {
    const response = await fetch(API + path, {
        method,
        credentials: "include",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json"
        },
        ...(body !== undefined
            ? { body: JSON.stringify(body) }
            : {})
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "Permintaan gagal."
        );
    }

    return result.data;
}

function formatDate(value) {
    if (!value) return "-";

    return new Date(value).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta"
    });
}

export default function VerificationPage({
    notify,
    guard,
    onDirty
}) {
    const [items, setItems] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [note, setNote] = useState("");

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [category, setCategory] = useState("");

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [loadError, setLoadError] = useState("");

    const selected = items.find(
        item => item.id === selectedId
    );

    // =====================================
    // READ - DAFTAR PENGAJUAN
    // =====================================

    async function loadVerification() {
        setLoading(true);
        setLoadError("");

        try {
            const data = await request();

            setItems(data);

        } catch (error) {
            setLoadError(error.message);
            notify(error.message, "error");

        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadVerification();
    }, []);

    function openDetail(item) {
        guard(() => {
            setSelectedId(item.id);
            setNote("");
            onDirty(false);
        });
    }

    function closeDetail() {
        setSelectedId(null);
        setNote("");
        onDirty(false);
    }

    // =====================================
    // DOWNLOAD DOKUMEN
    // =====================================

    async function downloadDocument() {
        if (!selected || busy) return;

        setBusy(true);

        try {
            const response = await fetch(
                API + "/" + selected.id + "/dokumen",
                {
                    credentials: "include",
                    cache: "no-store"
                }
            );

            if (!response.ok) {
                throw new Error(
                    "Dokumen gagal diunduh."
                );
            }

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);

            const extension = {
                "image/jpeg": ".jpg",
                "image/png": ".png",
                "application/pdf": ".pdf"
            }[selected.document_mime];

            const link = document.createElement("a");

            link.href = url;
            link.download =
                "verifikasi-" +
                selected.id +
                (extension || "");

            document.body.appendChild(link);

            link.click();
            link.remove();

            setTimeout(() => {
                URL.revokeObjectURL(url);
            }, 1000);

            notify("Dokumen berhasil diunduh.");

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    // =====================================
    // SETUJUI ATAU TOLAK VERIFIKASI
    // =====================================

    async function review(nextStatus) {
        if (!selected || busy) return;

        if (
            nextStatus === "Ditolak" &&
            !note.trim()
        ) {
            notify(
                "Alasan penolakan wajib diisi.",
                "warning"
            );
            return;
        }

        if (!window.confirm(
            nextStatus === "Disetujui"
                ? "Pastikan dokumen sudah diperiksa. Setujui verifikasi ini?"
                : "Tolak pengajuan verifikasi ini?"
        )) return;

        setBusy(true);

        try {
            const stored = await request(
                "/" + selected.id + "/review",
                "PUT",
                {
                    status: nextStatus,
                    admin_note: note.trim()
                }
            );

            setItems(current =>
                current.map(item =>
                    item.id === stored.id
                        ? stored
                        : item.user_id === stored.user_id
                            ? {
                                ...item,
                                current_category:
                                    stored.current_category
                            }
                            : item
                )
            );

            setNote("");
            onDirty(false);

            notify(
                nextStatus === "Disetujui"
                    ? "Verifikasi berhasil disetujui."
                    : "Pengajuan verifikasi ditolak."
            );

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    // =====================================
    // CABUT VERIFIKASI
    // =====================================

    async function revoke() {
        if (!selected || busy) return;

        if (!note.trim()) {
            notify(
                "Alasan pencabutan wajib diisi.",
                "warning"
            );
            return;
        }

        if (!window.confirm(
            "Cabut verifikasi ini? Kategori penumpang akan kembali menjadi Umum."
        )) return;

        setBusy(true);

        try {
            const stored = await request(
                "/" + selected.id + "/revoke",
                "PUT",
                {
                    revoke_reason: note.trim()
                }
            );

            setItems(current =>
                current.map(item =>
                    item.id === stored.id
                        ? stored
                        : item.user_id === stored.user_id
                            ? {
                                ...item,
                                current_category:
                                    stored.current_category
                            }
                            : item
                )
            );

            setNote("");
            onDirty(false);

            notify("Verifikasi berhasil dicabut.");

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    // =====================================
    // PENCARIAN DAN FILTER
    // =====================================

    const results = items.filter(item => {
        const keyword = search.toLowerCase();

        const text = [
            item.user_name,
            item.user_email,
            item.institution,
            item.student_number
        ].join(" ").toLowerCase();

        return text.includes(keyword) &&
            (!status || item.status === status) &&
            (!category || item.category === category);
    });

    return (
        <>
            <PageHeading
                title="Verifikasi Pendidikan"
                description="Kelola pengajuan tarif khusus pelajar dan mahasiswa."
            />

            <Stats items={[
                [
                    "Total pengajuan",
                    items.length,
                    "Seluruh riwayat verifikasi"
                ],
                [
                    "Menunggu",
                    items.filter(
                        i => i.status === "Menunggu"
                    ).length,
                    "Perlu diperiksa"
                ],
                [
                    "Disetujui",
                    items.filter(
                        i => i.status === "Disetujui"
                    ).length,
                    "Verifikasi aktif"
                ],
                [
                    "Ditolak",
                    items.filter(
                        i => i.status === "Ditolak"
                    ).length,
                    "Pengajuan ditolak"
                ],
                [
                    "Dicabut",
                    items.filter(
                        i => i.status === "Dicabut"
                    ).length,
                    "Verifikasi dicabut"
                ]
            ]} />

            {loadError && (
                <p className="admin-form-error" role="alert">
                    {loadError}
                </p>
            )}

            <Panel
                title="Daftar pengajuan verifikasi"
                description="Data pengajuan pendidikan dari MySQL."
                className="admin-list-panel"
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari nama, sekolah, atau NIS/NIM"
                    />

                    <Filter
                        label="Kategori"
                        value={category}
                        onChange={setCategory}
                        options={[
                            ["", "Semua kategori"],
                            ["pelajar", "Pelajar"],
                            ["mahasiswa", "Mahasiswa"]
                        ]}
                    />

                    <Filter
                        label="Status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            ["", "Semua status"],
                            "Menunggu",
                            "Disetujui",
                            "Ditolak",
                            "Dicabut"
                        ]}
                    />

                    <button
                        className="admin-button secondary"
                        disabled={busy || loading}
                        onClick={() => guard(() => {
                            closeDetail();
                            loadVerification();
                        })}
                    >
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p>Memuat pengajuan verifikasi...</p>
                ) : (
                    <DataTable
                        columns={[
                            { key: "name", label: "Penumpang" },
                            { key: "category", label: "Kategori" },
                            { key: "institution", label: "Instansi" },
                            { key: "date", label: "Pengajuan (WIB)" },
                            { key: "status", label: "Status" },
                            { key: "action", label: "Aksi" }
                        ]}
                        rows={results.map(item => ({
                            id: item.id,

                            name: (
                                <>
                                    <strong>
                                        {item.user_name}
                                    </strong>
                                    <small>
                                        {item.user_email}
                                    </small>
                                </>
                            ),

                            category: categories[item.category],

                            institution: item.institution,

                            date: formatDate(item.created_at),

                            status: (
                                <Badge>{item.status}</Badge>
                            ),

                            action: (
                                <button
                                    className="admin-text-button"
                                    disabled={busy}
                                    onClick={() => openDetail(item)}
                                >
                                    {item.status === "Menunggu"
                                        ? "Periksa"
                                        : "Lihat detail"}
                                </button>
                            )
                        }))}
                    />
                )}

                {!loading && !loadError && items.length === 0 && (
                    <p>Belum ada pengajuan verifikasi pendidikan.</p>
                )}
            </Panel>

            {selected && (
                <div className="admin-two-columns">

                    <Panel
                        title="Detail penumpang"
                        description={
                            "Pengajuan #" + selected.id
                        }
                    >
                        <Field label="Nama penumpang">
                            <input
                                readOnly
                                value={selected.user_name}
                            />
                        </Field>

                        <Field label="Email penumpang">
                            <input
                                readOnly
                                value={selected.user_email}
                            />
                        </Field>

                        <Field label="Kategori akun saat ini">
                            <input
                                readOnly
                                value={
                                    categories[
                                        selected.current_category
                                    ]
                                }
                            />
                        </Field>

                        <Field label="Kategori yang diajukan">
                            <input
                                readOnly
                                value={
                                    categories[selected.category]
                                }
                            />
                        </Field>

                        <Field label="Sekolah atau universitas">
                            <input
                                readOnly
                                value={selected.institution}
                            />
                        </Field>

                        <Field label="NIS / NIM">
                            <input
                                readOnly
                                value={selected.student_number}
                            />
                        </Field>

                        <Field label="Tanggal pengajuan">
                            <input
                                readOnly
                                value={formatDate(selected.created_at)}
                            />
                        </Field>

                        <Badge>{selected.status}</Badge>
                    </Panel>

                    <Panel
                        title="Pemeriksaan dokumen"
                        description="Periksa identitas sebelum memberikan keputusan."
                    >
                        <div className="admin-callout">
                            <strong>Dokumen identitas</strong>

                            <p>{selected.document_name}</p>

                            <p>
                                Ukuran: {
                                    (
                                        selected.document_size /
                                        1024 / 1024
                                    ).toFixed(2)
                                } MB
                            </p>

                            <button
                                className="admin-button secondary"
                                disabled={busy}
                                onClick={downloadDocument}
                            >
                                Unduh dokumen
                            </button>
                        </div>

                        {selected.status === "Menunggu" && (
                            <div className="admin-editor">

                                <Field label="Catatan pemeriksaan">
                                    <textarea
                                        rows={5}
                                        maxLength={1000}
                                        disabled={busy}
                                        value={note}
                                        placeholder="Catatan atau alasan penolakan..."
                                        onChange={event => {
                                            setNote(event.target.value);
                                            onDirty(true);
                                        }}
                                    />
                                </Field>

                                <p className="admin-form-hint">
                                    Alasan wajib diisi apabila
                                    pengajuan ditolak.
                                </p>

                                <div className="admin-form-actions">

                                    <button
                                        className="admin-button secondary"
                                        disabled={busy}
                                        style={{ color: "#dc2626" }}
                                        onClick={() => review("Ditolak")}
                                    >
                                        Tolak
                                    </button>

                                    <button
                                        className="admin-button"
                                        disabled={busy}
                                        onClick={() => review("Disetujui")}
                                    >
                                        Setujui verifikasi
                                    </button>

                                </div>
                            </div>
                        )}

                        {selected.status !== "Menunggu" && (
                            <>
                                <Field label="Catatan pemeriksaan">
                                    <textarea
                                        readOnly
                                        rows={3}
                                        value={
                                            selected.admin_note ||
                                            "Tidak ada catatan."
                                        }
                                    />
                                </Field>

                                <Field label="Diperiksa oleh">
                                    <input
                                        readOnly
                                        value={
                                            selected.reviewer_name ||
                                            "Admin SmartStop"
                                        }
                                    />
                                </Field>

                                <Field label="Waktu pemeriksaan">
                                    <input
                                        readOnly
                                        value={
                                            formatDate(
                                                selected.reviewed_at
                                            )
                                        }
                                    />
                                </Field>
                            </>
                        )}

                        {selected.status === "Disetujui" && (
                            <>
                                <div className="admin-callout">
                                    Penumpang telah mendapatkan
                                    hak tarif khusus pendidikan.
                                </div>

                                <Field label="Alasan pencabutan">
                                    <textarea
                                        rows={4}
                                        maxLength={1000}
                                        disabled={busy}
                                        value={note}
                                        placeholder="Isi jika ingin mencabut verifikasi..."
                                        onChange={event => {
                                            setNote(event.target.value);
                                            onDirty(true);
                                        }}
                                    />
                                </Field>

                                <button
                                    className="admin-button secondary"
                                    style={{ color: "#dc2626" }}
                                    disabled={busy}
                                    onClick={revoke}
                                >
                                    Cabut verifikasi
                                </button>
                            </>
                        )}

                        {selected.status === "Dicabut" && (
                            <>
                                <Field label="Alasan pencabutan">
                                    <textarea
                                        readOnly
                                        rows={4}
                                        value={
                                            selected.revoke_reason || "-"
                                        }
                                    />
                                </Field>

                                <Field label="Waktu pencabutan">
                                    <input
                                        readOnly
                                        value={
                                            formatDate(
                                                selected.revoked_at
                                            )
                                        }
                                    />
                                </Field>
                            </>
                        )}

                        {selected.status === "Ditolak" && (
                            <div className="admin-callout">
                                Penumpang dapat mengajukan
                                verifikasi ulang.
                            </div>
                        )}

                        <button
                            className="admin-button secondary"
                            disabled={busy}
                            style={{ marginTop: 20 }}
                            onClick={() => guard(closeDetail)}
                        >
                            Tutup detail
                        </button>

                    </Panel>
                </div>
            )}
        </>
    );
}