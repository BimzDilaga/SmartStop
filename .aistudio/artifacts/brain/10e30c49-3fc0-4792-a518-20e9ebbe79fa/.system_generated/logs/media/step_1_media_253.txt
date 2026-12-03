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

const API = BASE_URL + "/admin/masukan";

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

function formatDate(value) {
    if (!value) return "-";

    return new Date(value).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta"
    });
}

export default function FeedbackPage({
    notify,
    guard,
    onDirty
}) {
    const [items, setItems] = useState([]);

    const [selectedId, setSelectedId] = useState(null);
    const [reply, setReply] = useState("");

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
    // READ - MENGAMBIL MASUKAN
    // =====================================

    async function loadFeedback() {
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
        loadFeedback();
    }, []);

    function openFeedback(item) {
        guard(() => {
            setSelectedId(item.id);
            setReply("");
            onDirty(false);
        });
    }

    function closeFeedback() {
        setSelectedId(null);
        setReply("");
        onDirty(false);
    }

    function updateItem(stored) {
        setItems(current =>
            current.map(item =>
                item.id === stored.id
                    ? stored
                    : item
            )
        );
    }

    // =====================================
    // UPDATE - STATUS MASUKAN
    // =====================================

    async function processFeedback() {
        if (!selected || busy) return;

        setBusy(true);

        try {
            const stored = await request(
                "/" + selected.id + "/status",
                "PUT",
                { status: "Diproses" }
            );

            updateItem(stored);

            notify(
                "Masukan berhasil diubah menjadi Diproses."
            );

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    // =====================================
    // UPDATE - TANGGAPAN ADMIN
    // =====================================

    async function submitReply(event) {
        event.preventDefault();

        if (!selected || busy) return;

        if (!reply.trim()) {
            notify(
                "Tanggapan tidak boleh kosong.",
                "warning"
            );
            return;
        }

        if (!window.confirm(
            "Kirim tanggapan ini? Tanggapan yang sudah disimpan tidak dapat diubah."
        )) return;

        setBusy(true);

        try {
            const stored = await request(
                "/" + selected.id + "/tanggapan",
                "PUT",
                {
                    response: reply.trim()
                }
            );

            updateItem(stored);

            setReply("");
            onDirty(false);

            notify(
                "Tanggapan berhasil disimpan."
            );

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
            item.sender_name,
            item.sender_email,
            item.subject,
            item.message,
            item.category
        ].join(" ").toLowerCase();

        return text.includes(keyword) &&
            (!status || item.status === status) &&
            (!category || item.category === category);
    });

    return (
        <>
            <PageHeading
                title="Kritik dan Saran"
                description="Kelola masukan dan tanggapan penumpang SmartStop."
            />

            <Stats items={[
                [
                    "Total masukan",
                    items.length,
                    "Seluruh masukan pengguna"
                ],
                [
                    "Baru",
                    items.filter(
                        item => item.status === "Baru"
                    ).length,
                    "Belum ditinjau"
                ],
                [
                    "Diproses",
                    items.filter(
                        item => item.status === "Diproses"
                    ).length,
                    "Sedang ditinjau"
                ],
                [
                    "Ditanggapi",
                    items.filter(
                        item => item.status === "Ditanggapi"
                    ).length,
                    "Sudah diberikan tanggapan"
                ]
            ]} />

            {loadError && (
                <p className="admin-form-error" role="alert">
                    {loadError}
                </p>
            )}

            <Panel
                title="Daftar masukan"
                description="Data kritik dan saran langsung dari MySQL."
                className="admin-list-panel"
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari pengirim atau isi masukan"
                    />

                    <Filter
                        label="Kategori"
                        value={category}
                        onChange={setCategory}
                        options={[
                            ["", "Semua kategori"],
                            "Kritik",
                            "Saran",
                            "Keluhan",
                            "Lainnya"
                        ]}
                    />

                    <Filter
                        label="Status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            ["", "Semua status"],
                            "Baru",
                            "Diproses",
                            "Ditanggapi"
                        ]}
                    />

                    <button
                        className="admin-button secondary"
                        disabled={busy || loading}
                        onClick={loadFeedback}
                    >
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p>Memuat masukan...</p>
                ) : (
                    <DataTable
                        columns={[
                            { key: "sender", label: "Pengirim" },
                            { key: "subject", label: "Masukan" },
                            { key: "category", label: "Kategori" },
                            { key: "date", label: "Waktu (WIB)" },
                            { key: "status", label: "Status" },
                            { key: "action", label: "Aksi" }
                        ]}
                        rows={results.map(item => ({
                            id: item.id,

                            selected: selectedId === item.id,

                            sender: (
                                <>
                                    <strong>
                                        {item.sender_name}
                                    </strong>
                                    <small>
                                        {item.sender_email}
                                    </small>
                                </>
                            ),

                            subject: (
                                <>
                                    <strong>{item.subject}</strong>
                                    <small className="admin-table-excerpt">
                                        {item.message}
                                    </small>
                                </>
                            ),

                            category: item.category,

                            date: formatDate(item.created_at),

                            status: (
                                <Badge>{item.status}</Badge>
                            ),

                            action: (
                                <button
                                    className="admin-text-button"
                                    disabled={busy}
                                    onClick={() => openFeedback(item)}
                                >
                                    {item.status === "Ditanggapi"
                                        ? "Lihat tanggapan"
                                        : "Tinjau"}
                                </button>
                            )
                        }))}
                    />
                )}
            </Panel>

            {selected && (
                <div className="admin-two-columns">
                    <Panel
                        title="Detail masukan"
                        description={"Masukan #" + selected.id}
                    >
                        <Field label="Nama pengirim">
                            <input
                                readOnly
                                value={selected.sender_name}
                            />
                        </Field>

                        <Field label="Email pengirim">
                            <input
                                readOnly
                                value={selected.sender_email}
                            />
                        </Field>

                        <Field label="Kategori">
                            <input
                                readOnly
                                value={selected.category}
                            />
                        </Field>

                        <Field label="Judul masukan">
                            <input
                                readOnly
                                value={selected.subject}
                            />
                        </Field>

                        <Field label="Isi masukan">
                            <textarea
                                readOnly
                                rows={5}
                                value={selected.message}
                            />
                        </Field>

                        <div className="admin-preview-status">
                            <Badge>
                                {selected.status}
                            </Badge>

                            <span>
                                {formatDate(selected.created_at)}
                            </span>
                        </div>

                        {selected.status === "Baru" && (
                            <button
                                className="admin-button"
                                disabled={busy}
                                onClick={processFeedback}
                                style={{ marginTop: 20 }}
                            >
                                Tandai sedang diproses
                            </button>
                        )}
                    </Panel>

                    <Panel
                        title="Tanggapan admin"
                        description="Berikan tanggapan yang jelas kepada penumpang."
                    >
                        <ol className="admin-feedback-flow">
                            {["Baru", "Diproses", "Ditanggapi"].map(
                                step => (
                                    <li
                                        key={step}
                                        aria-current={
                                            selected.status === step
                                                ? "step"
                                                : undefined
                                        }
                                    >
                                        {step}
                                    </li>
                                )
                            )}
                        </ol>

                        {selected.status === "Ditanggapi" ? (
                            <>
                                <blockquote
                                    className="admin-feedback-quote"
                                    style={{ whiteSpace: "pre-wrap" }}
                                >
                                    {selected.response}
                                </blockquote>

                                <p className="admin-strong">
                                    {selected.admin_name ||
                                        "Admin SmartStop"}
                                </p>

                                <p className="admin-muted">
                                    {formatDate(selected.responded_at)}
                                </p>

                                <div className="admin-callout">
                                    Masukan ini sudah ditanggapi.
                                    Tanggapan tidak dapat diubah.
                                </div>

                                <button
                                    className="admin-button secondary"
                                    onClick={closeFeedback}
                                    style={{ marginTop: 20 }}
                                >
                                    Tutup
                                </button>
                            </>
                        ) : (
                            <form
                                className="admin-editor"
                                onSubmit={submitReply}
                            >
                                <Field label="Isi tanggapan">
                                    <textarea
                                        required
                                        rows={7}
                                        maxLength={5000}
                                        disabled={busy}
                                        value={reply}
                                        placeholder="Tuliskan tanggapan untuk penumpang..."
                                        onChange={event => {
                                            setReply(
                                                event.target.value
                                            );

                                            onDirty(true);
                                        }}
                                    />
                                </Field>

                                <p className="admin-form-hint">
                                    {reply.length}/5000 karakter
                                </p>

                                <div className="admin-form-actions">
                                    <button
                                        type="button"
                                        className="admin-button secondary"
                                        disabled={busy}
                                        onClick={() => guard(closeFeedback)}
                                    >
                                        Batal
                                    </button>

                                    <button
                                        type="submit"
                                        className="admin-button"
                                        disabled={busy}
                                    >
                                        {busy
                                            ? "Menyimpan..."
                                            : "Simpan tanggapan"}
                                    </button>
                                </div>
                            </form>
                        )}
                    </Panel>
                </div>
            )}
        </>
    );
}