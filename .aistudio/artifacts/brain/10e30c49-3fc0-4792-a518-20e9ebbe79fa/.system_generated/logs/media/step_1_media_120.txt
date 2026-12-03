import React, { useEffect, useState } from "react";

import {
    PageHeading,
    Panel,
    Field,
    Stats,
    DataTable
} from "./ui.jsx";

const BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:5000/api"
).replace(/\/+$/, "");

const API = BASE_URL + "/admin/tarif";

const categories = {
    umum: "Penumpang Umum",
    pelajar: "Pelajar",
    mahasiswa: "Mahasiswa"
};

const descriptions = {
    umum: "Tarif reguler penumpang",
    pelajar: "Khusus pelajar terverifikasi",
    mahasiswa: "Khusus mahasiswa terverifikasi"
};

function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(value);
}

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

export default function FaresPage({
    notify,
    guard,
    onDirty
}) {
    const [fares, setFares] = useState([]);
    const [editing, setEditing] = useState(null);
    const [nominal, setNominal] = useState("");

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [loadError, setLoadError] = useState("");

    // READ - Ambil tarif dari MySQL

    async function loadFares() {
        setLoading(true);
        setLoadError("");

        try {
            const data = await request();
            setFares(data);

        } catch (error) {
            setLoadError(error.message);
            notify(error.message, "error");

        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadFares();
    }, []);

    function openEdit(fare) {
        guard(() => {
            setEditing(fare);
            setNominal(String(fare.nominal));
            onDirty(false);
        });
    }

    function closeForm() {
        setEditing(null);
        setNominal("");
        onDirty(false);
    }

    // UPDATE - Simpan perubahan tarif

    async function submit(event) {
        event.preventDefault();

        if (busy || !editing) return;

        const value = Number(nominal);

        if (
            nominal.trim() === "" ||
            !Number.isInteger(value) ||
            value < 0 ||
            value > 1000000
        ) {
            notify(
                "Masukkan nominal tarif yang valid.",
                "warning"
            );
            return;
        }

        setBusy(true);

        try {
            const stored = await request(
                "/" + encodeURIComponent(editing.category),
                "PUT",
                { nominal: value }
            );

            setFares(current =>
                current.map(fare =>
                    fare.category === stored.category
                        ? stored
                        : fare
                )
            );

            notify("Tarif berhasil diperbarui.");

            closeForm();

        } catch (error) {
            notify(error.message, "error");

        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <PageHeading
                title="Kelola Tarif"
                description="Atur tarif perjalanan berdasarkan kategori penumpang."
            />

            <Stats items={
                ["umum", "pelajar", "mahasiswa"].map(category => {
                    const fare = fares.find(
                        item => item.category === category
                    );

                    return [
                        categories[category],
                        fare ? rupiah(fare.nominal) : "-",
                        descriptions[category]
                    ];
                })
            } />

            {loadError && (
                <p className="admin-form-error" role="alert">
                    {loadError}
                </p>
            )}

            {editing && (
                <Panel
                    title={"Ubah Tarif " +
                        categories[editing.category]}
                    description="Perubahan tarif akan tersimpan di database."
                >
                    <form
                        className="admin-editor"
                        onSubmit={submit}
                    >
                        <Field label="Kategori penumpang">
                            <input
                                readOnly
                                value={
                                    categories[editing.category]
                                }
                            />
                        </Field>

                        <Field label="Tarif sebelumnya">
                            <input
                                readOnly
                                value={rupiah(editing.nominal)}
                            />
                        </Field>

                        <Field label="Nominal tarif baru (Rp)">
                            <input
                                required
                                type="number"
                                min="0"
                                max="1000000"
                                step="1"
                                disabled={busy}
                                value={nominal}
                                onChange={event => {
                                    setNominal(event.target.value);
                                    onDirty(true);
                                }}
                            />
                        </Field>

                        <div className="admin-form-actions">
                            <button
                                type="button"
                                className="admin-button secondary"
                                disabled={busy}
                                onClick={() => guard(closeForm)}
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
                                    : "Simpan tarif"}
                            </button>
                        </div>
                    </form>
                </Panel>
            )}

            <Panel
                title="Daftar Tarif"
                description="Data tarif perjalanan dari MySQL."
                className="admin-list-panel"
            >
                {loading ? (
                    <p>Memuat data tarif...</p>
                ) : (
                    <DataTable
                        columns={[
                            {
                                key: "category",
                                label: "Kategori"
                            },
                            {
                                key: "nominal",
                                label: "Tarif"
                            },
                            {
                                key: "description",
                                label: "Ketentuan"
                            },
                            {
                                key: "action",
                                label: "Aksi"
                            }
                        ]}

                        rows={fares.map(fare => ({
                            id: fare.id,

                            category: (
                                <strong>
                                    {categories[fare.category]}
                                </strong>
                            ),

                            nominal: (
                                <strong className="admin-accent">
                                    {rupiah(fare.nominal)}
                                </strong>
                            ),

                            description:
                                descriptions[fare.category],

                            action: (
                                <button
                                    className="admin-text-button"
                                    disabled={busy}
                                    onClick={() => openEdit(fare)}
                                >
                                    Ubah tarif
                                </button>
                            )
                        }))}
                    />
                )}

                <button
                    className="admin-button secondary"
                    disabled={loading || busy || !!editing}
                    onClick={loadFares}
                    style={{ marginTop: 16 }}
                >
                    Refresh
                </button>
            </Panel>

            <Panel title="Ketentuan tarif">
                <div className="admin-callout">
                    <strong>Tarif khusus pendidikan</strong>

                    <p>
                        Tarif pelajar dan mahasiswa hanya
                        berlaku untuk penumpang yang telah
                        menyelesaikan verifikasi identitas.
                    </p>
                </div>

                <p className="admin-form-hint">
                    Perubahan tarif nantinya berlaku untuk
                    pemesanan baru dan tidak mengubah harga
                    tiket yang sudah dibeli.
                </p>
            </Panel>
        </>
    );
}