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

const API = BASE_URL + "/admin/kendaraan";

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
    name: "",
    plate_number: "",
    capacity: "",
    status: "Tersedia"
});

export default function VehiclesPage({
    notify,
    guard,
    onDirty
}) {
    const [vehicles, setVehicles] = useState([]);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");

    const [form, setForm] = useState(blank);
    const [editing, setEditing] = useState(null);
    const [formOpen, setFormOpen] = useState(false);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    // READ
    async function loadVehicles() {
        setLoading(true);

        try {
            const data = await request();
            setVehicles(data);
        } catch (error) {
            notify(error.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadVehicles();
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

    function openEdit(vehicle) {
        guard(() => {
            setEditing(vehicle.id);
            setForm({ ...vehicle });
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

    // CREATE DAN UPDATE
    async function submit(event) {
        event.preventDefault();

        if (busy) return;

        const record = {
            ...form,
            id: form.id.trim().toUpperCase(),
            name: form.name.trim(),
            plate_number: form.plate_number
                .trim()
                .toUpperCase(),
            capacity: Number(form.capacity)
        };

        if (
            !record.id ||
            !record.name ||
            !record.plate_number
        ) {
            notify(
                "Lengkapi data kendaraan terlebih dahulu.",
                "warning"
            );
            return;
        }

        if (
            !Number.isInteger(record.capacity) ||
            record.capacity < 1 ||
            record.capacity > 200
        ) {
            notify(
                "Kapasitas harus antara 1 sampai 200.",
                "warning"
            );
            return;
        }

        setBusy(true);

        try {
            const stored = editing
                ? await request(
                    "/" + encodeURIComponent(editing),
                    "PUT",
                    record
                )
                : await request("", "POST", record);

            setVehicles(current =>
                editing
                    ? current.map(vehicle =>
                        vehicle.id === editing
                            ? stored
                            : vehicle
                    )
                    : [...current, stored]
            );

            notify(
                editing
                    ? "Kendaraan berhasil diperbarui."
                    : "Kendaraan berhasil ditambahkan."
            );

            closeForm();

        } catch (error) {
            notify(error.message, "error");
        } finally {
            setBusy(false);
        }
    }

    // DELETE - SOFT DELETE
    async function deactivate(vehicle) {
        if (busy) return;

        if (!window.confirm(
            `Nonaktifkan ${vehicle.name}?`
        )) return;

        setBusy(true);

        try {
            await request(
                "/" + encodeURIComponent(vehicle.id),
                "DELETE"
            );

            setVehicles(current =>
                current.filter(
                    item => item.id !== vehicle.id
                )
            );

            if (editing === vehicle.id) {
                closeForm();
            }

            notify(
                "Kendaraan berhasil dinonaktifkan."
            );

        } catch (error) {
            notify(error.message, "error");
        } finally {
            setBusy(false);
        }
    }

    const results = vehicles.filter(vehicle => {
        const keyword = search.toLowerCase();

        const matches =
            `${vehicle.id} ${vehicle.name} ${vehicle.plate_number}`
                .toLowerCase()
                .includes(keyword);

        return matches && (
            !status || vehicle.status === status
        );
    });

    return (
        <>
            <PageHeading
                title="Kelola Kendaraan"
                description="Kelola armada bus dan status operasional SmartStop."
                action={
                    <button
                        className="admin-button"
                        disabled={busy || loading}
                        onClick={openCreate}
                    >
                        + Tambah kendaraan
                    </button>
                }
            />

            <Stats items={[
                [
                    "Total armada",
                    vehicles.length,
                    "Kendaraan terdaftar"
                ],
                [
                    "Tersedia",
                    vehicles.filter(
                        v => v.status === "Tersedia"
                    ).length,
                    "Siap digunakan"
                ],
                [
                    "Beroperasi",
                    vehicles.filter(
                        v => v.status === "Beroperasi"
                    ).length,
                    "Sedang beroperasi"
                ],
                [
                    "Perawatan",
                    vehicles.filter(
                        v => v.status === "Perawatan"
                    ).length,
                    "Dalam perawatan"
                ]
            ]} />

            {formOpen && (
                <Panel
                    title={
                        editing
                            ? "Ubah kendaraan"
                            : "Tambah kendaraan"
                    }
                    description="Lengkapi informasi armada bus."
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
                            <div className="admin-field-row">
                                <Field label="Kode kendaraan">
                                    <input
                                        required
                                        maxLength={24}
                                        pattern="[A-Za-z0-9][A-Za-z0-9\\-]{0,23}"
                                        readOnly={editing !== null}
                                        placeholder="BUS-04"
                                        value={form.id}
                                        onChange={e => change(
                                            "id", e.target.value
                                        )}
                                    />
                                </Field>

                                <Field label="Nama kendaraan">
                                    <input
                                        required
                                        maxLength={100}
                                        placeholder="Bus SmartStop 04"
                                        value={form.name}
                                        onChange={e => change(
                                            "name", e.target.value
                                        )}
                                    />
                                </Field>
                            </div>

                            <div className="admin-field-row">
                                <Field label="Nomor polisi">
                                    <input
                                        required
                                        maxLength={20}
                                        placeholder="R 1234 XX"
                                        value={form.plate_number}
                                        onChange={e => change(
                                            "plate_number",
                                            e.target.value
                                        )}
                                    />
                                </Field>

                                <Field label="Kapasitas penumpang">
                                    <input
                                        required
                                        type="number"
                                        min="1"
                                        max="200"
                                        value={form.capacity}
                                        onChange={e => change(
                                            "capacity",
                                            e.target.value
                                        )}
                                    />
                                </Field>
                            </div>

                            <Field label="Status kendaraan">
                                <select
                                    value={form.status}
                                    onChange={e => change(
                                        "status",
                                        e.target.value
                                    )}
                                >
                                    <option>Tersedia</option>
                                    <option>Beroperasi</option>
                                    <option>Perawatan</option>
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
                                        : "Simpan kendaraan"}
                                </button>
                            </div>
                        </fieldset>
                    </form>
                </Panel>
            )}

            <Panel
                title="Daftar kendaraan"
                description="Data armada langsung dari database MySQL."
                className="admin-list-panel"
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari nama, kode, atau nomor polisi"
                    />

                    <Filter
                        label="Status kendaraan"
                        value={status}
                        onChange={setStatus}
                        options={[
                            ["", "Semua status"],
                            "Tersedia",
                            "Beroperasi",
                            "Perawatan"
                        ]}
                    />

                    <button
                        className="admin-button secondary"
                        disabled={loading || busy}
                        onClick={loadVehicles}
                    >
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p>Memuat data kendaraan...</p>
                ) : (
                    <DataTable
                        columns={[
                            { key: "code", label: "Kode" },
                            { key: "name", label: "Nama kendaraan" },
                            { key: "plate", label: "Nomor polisi" },
                            { key: "capacity", label: "Kapasitas" },
                            { key: "status", label: "Status" },
                            { key: "action", label: "Aksi" }
                        ]}
                        rows={results.map(vehicle => ({
                            id: vehicle.id,

                            code: (
                                <strong className="admin-accent">
                                    {vehicle.id}
                                </strong>
                            ),

                            name: <strong>{vehicle.name}</strong>,

                            plate: vehicle.plate_number,

                            capacity:
                                vehicle.capacity + " penumpang",

                            status: (
                                <Badge>{vehicle.status}</Badge>
                            ),

                            action: (
                                <div className="admin-inline-actions">
                                    <button
                                        className="admin-text-button"
                                        disabled={busy}
                                        onClick={() => openEdit(vehicle)}
                                    >
                                        Ubah
                                    </button>

                                    <button
                                        className="admin-text-button"
                                        disabled={busy}
                                        onClick={() => guard(
                                            () => deactivate(vehicle)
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