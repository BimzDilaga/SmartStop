import React, { useEffect, useState } from "react";

import {
    Badge,
    DataTable,
    Field,
    Panel,
    PageHeading,
    Search,
    Filter,
    Stats
} from "./ui.jsx";

const BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:5000/api"
).replace(/\/+$/, "");

const API = BASE_URL + "/admin/informasi";

const categories = [
    "Pengumuman",
    "Perubahan Jadwal",
    "Perubahan Rute",
    "Gangguan Layanan"
];

async function request(path = "", method = "GET", body) {
    const response = await fetch(API + path, {
        method,
        credentials: "include",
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

const blank = () => ({
    id: "",
    title: "",
    category: "Pengumuman",
    content: "",
    status: "Draf"
});

function formatDate(value) {
    if (!value) return "-";

    return new Date(value).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta"
    });
}

export default function InformationPage({
    notify,
    guard,
    onDirty
}) {
    const [items, setItems] = useState([]);

    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [status, setStatus] = useState("");

    const [form, setForm] = useState(blank);
    const [editing, setEditing] = useState(null);
    const [formOpen, setFormOpen] = useState(false);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [loadError, setLoadError] = useState("");

    // =====================================
    // READ - AMBIL INFORMASI
    // =====================================

    async function loadInformation() {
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
        loadInformation();
    }, []);

    function change(key, value) {
        setForm(current => ({
            ...current,
            [key]: value
        }));

        onDirty(true);
    }

    function openCreate() {
        guard(() => {
            setEditing(null);
            setForm(blank());
            setFormOpen(true);
            onDirty(false);
        });
    }

    function openEdit(item) {
        guard(() => {
            setEditing(item.id);
            setForm({ ...item });
            setFormOpen(true);
            onDirty(false);
        });
    }

    function closeForm() {
        setEditing(null);
        setForm(blank());
        setFormOpen(false);
        onDirty(false);
    }

    // =====================================
    // CREATE DAN UPDATE
    // =====================================

    async function submit(event) {
        event.preventDefault();

        if (busy) return;

        if (!form.title.trim() || !form.content.trim()) {
            notify(
                "Judul dan isi informasi wajib diisi.",
                "warning"
            );
            return;
        }

        const record = {
            id: editing || (
                "INF-" +
                crypto.randomUUID()
                    .replace(/-/g, "")
                    .slice(0, 16)
                    .toUpperCase()
            ),
            title: form.title.trim(),
            category: form.category,
            content: form.content.trim(),
            status: form.status
        };

        setBusy(true);

        try {
            const stored = editing
                ? await request(
                    "/" + encodeURIComponent(editing),
                    "PUT",
                    record
                )
                : await request(
                    "",
                    "POST",
                    record
                );

            setItems(current =>
                editing
                    ? current.map(item =>
                        item.id === editing
                            ? stored
                            : item
                    )
                    : [stored, ...current]
            );

            notify(
                stored.status === "Dipublikasikan"
                    ? "Informasi berhasil dipublikasikan."
                    : "Informasi berhasil disimpan sebagai draf."
            );

            closeForm();

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    // =====================================
    // DELETE - SOFT DELETE
    // =====================================

    async function deactivate(item) {
        if (busy) return;

        if (!window.confirm(
            `Nonaktifkan informasi "${item.title}"?`
        )) return;

        setBusy(true);

        try {
            await request(
                "/" + encodeURIComponent(item.id),
                "DELETE"
            );

            setItems(current =>
                current.filter(
                    info => info.id !== item.id
                )
            );

            if (editing === item.id) {
                closeForm();
            }

            notify("Informasi berhasil dinonaktifkan.");

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    const results = items.filter(item => {
        const keyword = search.toLowerCase();

        const text = [
            item.title,
            item.content,
            item.category
        ].join(" ").toLowerCase();

        return text.includes(keyword) &&
            (!category || item.category === category) &&
            (!status || item.status === status);
    });

    return (
        <>
            <PageHeading
                title="Info Layanan"
                description="Kelola pengumuman dan informasi perjalanan SmartStop."
                action={
                    <button
                        className="admin-button"
                        disabled={busy || loading || !!loadError}
                        onClick={openCreate}
                    >
                        + Buat informasi
                    </button>
                }
            />

            <Stats items={[
                [
                    "Total informasi",
                    items.length,
                    "Informasi tersimpan"
                ],
                [
                    "Dipublikasikan",
                    items.filter(
                        i => i.status === "Dipublikasikan"
                    ).length,
                    "Informasi terpublikasi"
                ],
                [
                    "Draf",
                    items.filter(
                        i => i.status === "Draf"
                    ).length,
                    "Belum dipublikasikan"
                ],
                [
                    "Gangguan layanan",
                    items.filter(
                        i => i.category === "Gangguan Layanan"
                        && i.status === "Dipublikasikan"
                    ).length,
                    "Informasi gangguan terpublikasi"
                ]
            ]} />

            {loadError && (
                <p className="admin-form-error" role="alert">
                    {loadError}
                </p>
            )}

            {formOpen && (
                <div className="admin-two-columns">

                    <Panel
                        title={
                            editing
                                ? "Ubah informasi"
                                : "Buat informasi layanan"
                        }
                        description="Lengkapi isi pengumuman."
                    >
                        <form
                            className="admin-editor"
                            onSubmit={submit}
                        >
                            <fieldset
                                disabled={busy}
                                style={{
                                    border: 0,
                                    padding: 0,
                                    margin: 0
                                }}
                            >
                                <Field label="Judul informasi">
                                    <input
                                        required
                                        maxLength={150}
                                        value={form.title}
                                        placeholder="Judul pengumuman"
                                        onChange={e => change(
                                            "title",
                                            e.target.value
                                        )}
                                    />
                                </Field>

                                <Field label="Kategori">
                                    <select
                                        value={form.category}
                                        onChange={e => change(
                                            "category",
                                            e.target.value
                                        )}
                                    >
                                        {categories.map(item => (
                                            <option key={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </Field>

                                <Field label="Isi informasi">
                                    <textarea
                                        required
                                        rows={7}
                                        maxLength={10000}
                                        value={form.content}
                                        placeholder="Tuliskan informasi layanan..."
                                        onChange={e => change(
                                            "content",
                                            e.target.value
                                        )}
                                    />
                                </Field>

                                <Field label="Status informasi">
                                    <select
                                        value={form.status}
                                        onChange={e => change(
                                            "status",
                                            e.target.value
                                        )}
                                    >
                                        <option>Draf</option>
                                        <option>Dipublikasikan</option>
                                    </select>
                                </Field>

                                <div className="admin-form-actions">
                                    <button
                                        type="button"
                                        className="admin-button secondary"
                                        onClick={() => guard(closeForm)}
                                    >
                                        Batal
                                    </button>

                                    <button
                                        type="submit"
                                        className="admin-button"
                                    >
                                        {busy
                                            ? "Menyimpan..."
                                            : form.status === "Dipublikasikan"
                                                ? "Publikasikan"
                                                : "Simpan draf"}
                                    </button>
                                </div>
                            </fieldset>
                        </form>
                    </Panel>

                    <Panel
                        title="Pratinjau informasi"
                        description="Lihat isi pengumuman sebelum disimpan."
                    >
                        <div className="admin-info-preview">
                            <p>{form.category}</p>

                            <h3>
                                {form.title || "Judul informasi"}
                            </h3>

                            <div>
                                {form.content ||
                                    "Isi informasi akan tampil di sini."}
                            </div>
                        </div>

                        <div className="admin-preview-status">
                            <Badge>{form.status}</Badge>
                        </div>

                        <p className="admin-form-hint">
                            Informasi berstatus draf hanya
                            ditujukan untuk pengelolaan admin.
                        </p>
                    </Panel>
                </div>
            )}

            <Panel
                title="Daftar informasi layanan"
                description="Data pengumuman langsung dari MySQL."
                className="admin-list-panel"
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari judul atau isi informasi"
                    />

                    <Filter
                        label="Kategori"
                        value={category}
                        onChange={setCategory}
                        options={[
                            ["", "Semua kategori"],
                            ...categories
                        ]}
                    />

                    <Filter
                        label="Status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            ["", "Semua status"],
                            "Draf",
                            "Dipublikasikan"
                        ]}
                    />

                    <button
                        className="admin-button secondary"
                        disabled={loading || busy}
                        onClick={loadInformation}
                    >
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p>Memuat informasi...</p>
                ) : (
                    <DataTable
                        columns={[
                            { key: "title", label: "Judul" },
                            { key: "category", label: "Kategori" },
                            { key: "author", label: "Pembuat" },
                            { key: "date", label: "Publikasi (WIB)" },
                            { key: "status", label: "Status" },
                            { key: "action", label: "Aksi" }
                        ]}
                        rows={results.map(item => ({
                            id: item.id,

                            title: (
                                <>
                                    <strong>{item.title}</strong>

                                    <small className="admin-table-excerpt">
                                        {item.content}
                                    </small>
                                </>
                            ),

                            category: item.category,

                            author: item.author,

                            date: formatDate(item.published_at),

                            status: (
                                <Badge>{item.status}</Badge>
                            ),

                            action: (
                                <div className="admin-inline-actions">
                                    <button
                                        className="admin-text-button"
                                        disabled={busy}
                                        onClick={() => openEdit(item)}
                                    >
                                        Ubah
                                    </button>

                                    <button
                                        className="admin-text-button"
                                        disabled={busy}
                                        onClick={() => guard(
                                            () => deactivate(item)
                                        )}
                                    >
                                        Nonaktifkan
                                    </button>
                                </div>
                            )
                        }))}
                    />
                )}
            </Panel>
        </>
    );
}