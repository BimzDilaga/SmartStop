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

async function request(path, method = "GET", body) {
    const response = await fetch(
        BASE_URL + "/admin/" + path,
        {
            method,
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            ...(body !== undefined
                ? { body: JSON.stringify(body) }
                : {})
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "Permintaan gagal."
        );
    }

    return result.data;
}

const DAYS = [
    "Senin",
    "Selasa",
    "Rabu",
    "Kamis",
    "Jumat",
    "Sabtu",
    "Minggu"
];

const blank = () => ({
    id: "",
    route_id: "",
    vehicle_id: "",
    driver_id: "",
    departure_time: "",
    arrival_time: "",
    status: "Draf",
    days: []
});

export default function SchedulesPage({
    notify,
    guard,
    onDirty
}) {
    const [schedules, setSchedules] = useState([]);
    const [routes, setRoutes] = useState([]);
    const [vehicles, setVehicles] = useState([]);
    const [drivers, setDrivers] = useState([]);

    const [form, setForm] = useState(blank);
    const [editing, setEditing] = useState(null);
    const [formOpen, setFormOpen] = useState(false);

    const [search, setSearch] = useState("");
    const [dayFilter, setDayFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("");

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [loadError, setLoadError] = useState("");

    // =====================================
    // READ - DATA DARI MYSQL
    // =====================================

    async function loadData() {
        setLoading(true);
        setLoadError("");

        try {
            const [s, r, v, u] = await Promise.all([
                request("jadwal"),
                request("rute"),
                request("kendaraan"),
                request("akun")
            ]);

            setSchedules(s);
            setRoutes(r);
            setVehicles(v);

            setDrivers(
                u.filter(user =>
                    user.role === "sopir" &&
                    user.status === "aktif"
                )
            );

        } catch (error) {
            setLoadError(error.message);
            notify(error.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadData();
    }, []);

    function change(key, value) {
        setForm(current => ({
            ...current,
            [key]: value
        }));

        onDirty(true);
    }

    function toggleDay(day) {
        setForm(current => ({
            ...current,
            days: current.days.includes(day)
                ? current.days.filter(d => d !== day)
                : [...current.days, day]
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

    function openEdit(schedule) {
        guard(() => {
            setEditing(schedule.id);
            setForm({
                ...schedule,
                driver_id: String(schedule.driver_id)
            });

            setFormOpen(true);
            onDirty(false);
        });
    }

    function closeForm() {
        setFormOpen(false);
        setEditing(null);
        setForm(blank());
        onDirty(false);
    }

    // =====================================
    // CREATE DAN UPDATE
    // =====================================

    async function submit(event) {
        event.preventDefault();

        if (busy) return;

        if (
            !form.id.trim() ||
            !form.route_id ||
            !form.vehicle_id ||
            !form.driver_id
        ) {
            notify(
                "Lengkapi seluruh data jadwal.",
                "warning"
            );
            return;
        }

        if (
            !form.departure_time ||
            !form.arrival_time ||
            form.departure_time >= form.arrival_time
        ) {
            notify(
                "Jam tiba harus setelah jam keberangkatan.",
                "warning"
            );
            return;
        }

        if (!form.days.length) {
            notify(
                "Pilih minimal satu hari operasional.",
                "warning"
            );
            return;
        }

        const record = {
            ...form,
            id: form.id.trim().toUpperCase(),
            driver_id: Number(form.driver_id)
        };

        setBusy(true);

        try {
            const stored = editing
                ? await request(
                    "jadwal/" + encodeURIComponent(editing),
                    "PUT",
                    record
                )
                : await request(
                    "jadwal",
                    "POST",
                    record
                );

            setSchedules(current =>
                editing
                    ? current.map(item =>
                        item.id === editing ? stored : item
                    )
                    : [...current, stored]
            );

            notify(
                editing
                    ? "Jadwal berhasil diperbarui."
                    : "Jadwal berhasil ditambahkan."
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

    async function deactivate(schedule) {
        if (busy) return;

        if (!window.confirm(
            `Nonaktifkan jadwal ${schedule.id}?`
        )) return;

        setBusy(true);

        try {
            await request(
                "jadwal/" + encodeURIComponent(schedule.id),
                "DELETE"
            );

            setSchedules(current =>
                current.filter(
                    item => item.id !== schedule.id
                )
            );

            if (editing === schedule.id) {
                closeForm();
            }

            notify("Jadwal berhasil dinonaktifkan.");

        } catch (error) {
            notify(error.message, "error");
        } finally {
            setBusy(false);
        }
    }

    const results = schedules.filter(schedule => {
        const keyword = search.toLowerCase();

        const text = [
            schedule.id,
            schedule.route_name,
            schedule.vehicle_name,
            schedule.driver_name
        ].join(" ").toLowerCase();

        return text.includes(keyword) &&
            (!dayFilter ||
                schedule.days.includes(dayFilter)) &&
            (!statusFilter ||
                schedule.status === statusFilter);
    });

    const selectedRoute = routes.find(
        route => route.id === form.route_id
    );

    return (
        <>
            <PageHeading
                title="Kelola Jadwal"
                description="Atur jadwal operasional, rute, kendaraan, dan sopir."
                action={
                    <button
                        className="admin-button"
                        disabled={busy || loading || !!loadError}
                        onClick={openCreate}
                    >
                        + Tambah jadwal
                    </button>
                }
            />

            <Stats items={[
                [
                    "Total jadwal",
                    schedules.length,
                    "Jadwal tersimpan"
                ],
                [
                    "Jadwal aktif",
                    schedules.filter(
                        s => s.status === "Aktif"
                    ).length,
                    "Jadwal dipublikasikan"
                ],
                [
                    "Jadwal draf",
                    schedules.filter(
                        s => s.status === "Draf"
                    ).length,
                    "Belum dipublikasikan"
                ],
                [
                    "Sopir aktif",
                    drivers.length,
                    "Pengemudi tersedia"
                ]
            ]} />

            {loadError && (
                <p className="admin-form-error">
                    {loadError}
                </p>
            )}

            {formOpen && (
                <Panel
                    title={
                        editing
                            ? "Ubah jadwal"
                            : "Tambah jadwal perjalanan"
                    }
                    description="Tentukan armada dan waktu operasional."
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
                            <Field label="Kode jadwal">
                                <input
                                    required
                                    maxLength={24}
                                    readOnly={editing !== null}
                                    placeholder="JDW-001"
                                    value={form.id}
                                    onChange={e => change(
                                        "id",
                                        e.target.value
                                    )}
                                />
                            </Field>

                            <Field label="Rute perjalanan">
                                <select
                                    required
                                    value={form.route_id}
                                    onChange={e => change(
                                        "route_id",
                                        e.target.value
                                    )}
                                >
                                    <option value="">
                                        Pilih rute
                                    </option>

                                    {routes.map(route => (
                                        <option
                                            key={route.id}
                                            value={route.id}
                                        >
                                            {route.name}
                                            {" — "}
                                            {route.status}
                                        </option>
                                    ))}
                                </select>
                            </Field>

                            <div className="admin-field-row">
                                <Field label="Kendaraan">
                                    <select
                                        required
                                        value={form.vehicle_id}
                                        onChange={e => change(
                                            "vehicle_id",
                                            e.target.value
                                        )}
                                    >
                                        <option value="">
                                            Pilih kendaraan
                                        </option>

                                        {vehicles.map(vehicle => (
                                            <option
                                                key={vehicle.id}
                                                value={vehicle.id}
                                                disabled={
                                                    vehicle.status === "Perawatan"
                                                }
                                            >
                                                {vehicle.name}
                                                {" — "}
                                                {vehicle.plate_number}
                                                {" (" + vehicle.status + ")"}
                                            </option>
                                        ))}
                                    </select>
                                </Field>

                                <Field label="Sopir">
                                    <select
                                        required
                                        value={form.driver_id}
                                        onChange={e => change(
                                            "driver_id",
                                            e.target.value
                                        )}
                                    >
                                        <option value="">
                                            Pilih sopir
                                        </option>

                                        {drivers.map(driver => (
                                            <option
                                                key={driver.id}
                                                value={driver.id}
                                            >
                                                {driver.name}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            </div>

                            <div className="admin-field-row">
                                <Field label="Jam keberangkatan">
                                    <input
                                        required
                                        type="time"
                                        value={form.departure_time}
                                        onChange={e => change(
                                            "departure_time",
                                            e.target.value
                                        )}
                                    />
                                </Field>

                                <Field label="Estimasi tiba">
                                    <input
                                        required
                                        type="time"
                                        value={form.arrival_time}
                                        onChange={e => change(
                                            "arrival_time",
                                            e.target.value
                                        )}
                                    />
                                </Field>
                            </div>

                            <fieldset className="admin-days">
                                <legend>Hari operasional</legend>

                                <div>
                                    {DAYS.map(day => (
                                        <button
                                            key={day}
                                            type="button"
                                            aria-pressed={
                                                form.days.includes(day)
                                            }
                                            onClick={() => toggleDay(day)}
                                        >
                                            {day.slice(0, 3)}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>

                            <Field label="Status jadwal">
                                <select
                                    value={form.status}
                                    onChange={e => change(
                                        "status",
                                        e.target.value
                                    )}
                                >
                                    <option>Draf</option>

                                    <option
                                        disabled={
                                            selectedRoute?.status !== "Aktif"
                                        }
                                    >
                                        Aktif
                                    </option>
                                </select>
                            </Field>

                            {selectedRoute?.status === "Draf" && (
                                <p className="admin-form-hint">
                                    Rute masih berstatus draf.
                                    Jadwal belum dapat dipublikasikan.
                                </p>
                            )}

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
                                        : "Simpan jadwal"}
                                </button>
                            </div>
                        </fieldset>
                    </form>
                </Panel>
            )}

            <Panel
                title="Daftar jadwal"
                description="Data jadwal langsung dari MySQL."
                className="admin-list-panel"
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari jadwal, rute, bus, atau sopir"
                    />

                    <Filter
                        label="Hari operasional"
                        value={dayFilter}
                        onChange={setDayFilter}
                        options={[
                            ["", "Semua hari"],
                            ...DAYS
                        ]}
                    />

                    <Filter
                        label="Status jadwal"
                        value={statusFilter}
                        onChange={setStatusFilter}
                        options={[
                            ["", "Semua status"],
                            "Draf",
                            "Aktif"
                        ]}
                    />

                    <button
                        className="admin-button secondary"
                        disabled={busy || loading}
                        onClick={loadData}
                    >
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p>Memuat data jadwal...</p>
                ) : (
                    <DataTable
                        columns={[
                            { key: "code", label: "Kode" },
                            { key: "route", label: "Rute" },
                            { key: "vehicle", label: "Kendaraan" },
                            { key: "driver", label: "Sopir" },
                            { key: "time", label: "Jam perjalanan" },
                            { key: "days", label: "Hari" },
                            { key: "status", label: "Status" },
                            { key: "action", label: "Aksi" }
                        ]}
                        rows={results.map(schedule => ({
                            id: schedule.id,

                            code: (
                                <strong className="admin-accent">
                                    {schedule.id}
                                </strong>
                            ),

                            route: schedule.route_name,

                            vehicle: (
                                <>
                                    <strong>
                                        {schedule.vehicle_name}
                                    </strong>
                                    <small>
                                        {schedule.plate_number}
                                    </small>
                                </>
                            ),

                            driver: schedule.driver_name,

                            time:
                                schedule.departure_time +
                                " – " +
                                schedule.arrival_time,

                            days: schedule.days
                                .map(day => day.slice(0, 3))
                                .join(", "),

                            status: (
                                <Badge>
                                    {schedule.status}
                                </Badge>
                            ),

                            action: (
                                <div className="admin-inline-actions">
                                    <button
                                        disabled={busy}
                                        className="admin-text-button"
                                        onClick={() => openEdit(schedule)}
                                    >
                                        Ubah
                                    </button>

                                    <button
                                        disabled={busy}
                                        className="admin-text-button"
                                        onClick={() => guard(
                                            () => deactivate(schedule)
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