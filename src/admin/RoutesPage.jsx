import React, { useState } from "react";
import { smartStopApi } from "../services/smartstopApi.js";
import { matches } from "./data.js";

import {
    AdminDialog,
    Badge,
    DataTable,
    Field,
    Filter,
    Panel,
    Search,
    Stats,
    TableFooter,
    useEditor
} from "./ui.jsx";

const api = smartStopApi.admin.routes;

function RouteEditor({
    record,
    data,
    onSave,
    onDirty,
    onCancel,
    busy
}) {
    const { draft, change, dirty } =
        useEditor(record, onDirty);

    const [query, setQuery] = useState("");
    const [error, setError] = useState("");

    const candidates = data.stops.filter(stop =>
        !draft.stopIds.includes(stop.id) &&
        matches(query, stop.id, stop.name)
    );

    function move(index, delta) {
        const ids = [...draft.stopIds];

        [ids[index], ids[index + delta]] =
            [ids[index + delta], ids[index]];

        change({ stopIds: ids });
    }

    async function submit(event) {
        event.preventDefault();

        if (busy) return;

        setError("");

        if (draft.stopIds.length < 2) {
            setError("Pilih minimal dua titik singgah.");
            return;
        }

        if (!draft.id.trim() || !draft.name.trim()) {
            setError("Kode dan nama rute wajib diisi.");
            return;
        }

        const id = draft.id.trim().toUpperCase();

        if (data.routes.some(route =>
            route.id === id && route.id !== record.id
        )) {
            setError("Kode rute sudah digunakan.");
            return;
        }

        try {
            await onSave({
                ...draft,
                id,
                name: draft.name.trim()
            });
        } catch (err) {
            setError(err.message);
        }
    }

    return (
        <form className="admin-editor" onSubmit={submit}>
            <fieldset
                disabled={busy}
                style={{
                    border: 0,
                    padding: 0,
                    margin: 0,
                    display: "grid",
                    gap: "16px"
                }}
            >
                <div className="admin-field-row">
                    <Field label="Kode rute">
                        <input
                            required
                            value={draft.id}
                            readOnly={Boolean(record.id)}
                            maxLength={24}
                            placeholder="Contoh: K2-P"
                            onChange={e => change({
                                id: e.target.value.toUpperCase()
                            })}
                        />
                    </Field>

                    <Field label="Arah perjalanan">
                        <select
                            value={draft.direction}
                            onChange={e => change({
                                direction: e.target.value
                            })}
                        >
                            <option>Pergi</option>
                            <option>Pulang</option>
                        </select>
                    </Field>
                </div>

                <Field label="Nama rute">
                    <input
                        required
                        maxLength={100}
                        value={draft.name}
                        onChange={e => change({
                            name: e.target.value
                        })}
                    />
                </Field>

                <div className="admin-field-row">
                    <Field label="Wilayah">
                        <input
                            required
                            maxLength={100}
                            value={draft.area}
                            onChange={e => change({
                                area: e.target.value
                            })}
                        />
                    </Field>

                    <Field label="Durasi estimasi (menit)">
                        <input
                            type="number"
                            min="1"
                            max="1440"
                            value={draft.duration}
                            onChange={e => change({
                                duration: e.target.value
                            })}
                        />
                    </Field>
                </div>
<Field label="Status rute">
    <select
        value={draft.status}
        onChange={e => change({
            status: e.target.value
        })}
    >
        <option value="Draf">Draf</option>
        <option value="Aktif">Aktif</option>
    </select>
</Field>
                <div className="admin-route-editor">
                    <h3>
                        Urutan titik singgah
                        <span>
                            {draft.stopIds.length} titik
                        </span>
                    </h3>

                    <p>
                        Posisi pertama menjadi asal,
                        posisi terakhir menjadi tujuan.
                    </p>

                    <ol className="admin-sort-stops">
                        {draft.stopIds.map((id, index) => (
                            <li key={id}>
                                <span>
                                    {index === 0
                                        ? "OD"
                                        : String(index).padStart(2, "0")}
                                </span>

                                <strong>
                                    {data.stops.find(
                                        stop => stop.id === id
                                    )?.name || id}
                                </strong>

                                <div>
                                    <button
                                        type="button"
                                        disabled={index === 0}
                                        onClick={() => move(index, -1)}
                                    >
                                        ↑
                                    </button>

                                    <button
                                        type="button"
                                        disabled={
                                            index === draft.stopIds.length - 1
                                        }
                                        onClick={() => move(index, 1)}
                                    >
                                        ↓
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => change({
                                            stopIds: draft.stopIds.filter(
                                                item => item !== id
                                            )
                                        })}
                                    >
                                        ×
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ol>

                    <Search
                        value={query}
                        onChange={setQuery}
                        placeholder="Cari halte untuk ditambahkan"
                    />

                    <div className="admin-add-stops">
                        {candidates.map(stop => (
                            <button
                                type="button"
                                key={stop.id}
                                onClick={() => change({
                                    stopIds: [
                                        ...draft.stopIds,
                                        stop.id
                                    ]
                                })}
                            >
                                <span>
                                    <strong>{stop.name}</strong>
                                    <small>{stop.id}</small>
                                </span>
                                <span>+</span>
                            </button>
                        ))}

                        {!candidates.length && (
                            <p>Tidak ada halte lain yang cocok.</p>
                        )}
                    </div>
                </div>

                {error && (
                    <p className="admin-form-error" role="alert">
                        {error}
                    </p>
                )}

                <p className="admin-form-hint">
                    {dirty
                        ? "Ada perubahan yang belum disimpan."
                        : "Data rute tersimpan di MySQL."}
                </p>

                <div className="admin-form-actions">
                    <button
                        className="admin-button secondary"
                        type="button"
                        onClick={onCancel}
                    >
                        Batal
                    </button>

                    <button
                        className="admin-button"
                        type="submit"
                    >
                        {busy ? "Menyimpan..." : "Simpan rute"}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}

export default function RoutesPage({
    data,
    save,
    guard,
    onDirty,
    intent,
    removeRoute,
    notify
}) {
    const blank = () => ({
        id: "",
        name: "",
        area: "Banyumas–Purbalingga",
        direction: "Pergi",
        duration: "",
        status: "Draf",
        stopIds: []
    });

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [direction, setDirection] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const [editing, setEditing] = useState(() =>
        intent?.create
            ? blank()
            : data.routes.find(
                item => item.id === intent?.id
            ) || null
    );

    const results = data.routes.filter(route =>
        matches(search, route.id, route.name, route.area) &&
        (!status || route.status === status) &&
        (!direction || route.direction === direction)
    );

    // CREATE dan UPDATE
    async function saveRoute(record) {
        setBusy(true);

        try {
            const stored = editing.id
                ? await api.update(editing.id, record)
                : await api.create(record);

            save(
                "routes",
                stored,
                "Rute berhasil disimpan ke MySQL."
            );

            onDirty(false);
            setEditing(null);

        } finally {
            setBusy(false);
        }
    }

    // DELETE
    async function deactivate(route) {
        if (busy) return;

        if (!window.confirm(
            `Nonaktifkan rute ${route.name}?`
        )) return;

        setBusy(true);
        setError("");

        try {
            await api.remove(route.id);

            removeRoute(route.id);

            notify("Rute berhasil dinonaktifkan.");

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <div className="admin-page-heading">
                <div>
                    <h1 tabIndex={-1}>Kelola Rute</h1>
                    <p>
                        Kelola rute perjalanan beserta
                        urutan titik singgah.
                    </p>
                </div>

                <button
                    className="admin-button"
                    disabled={busy}
                    onClick={() => guard(
                        () => setEditing(blank())
                    )}
                >
                    + Tambah rute
                </button>
            </div>

            <Stats items={[
                [
                    "Total rute",
                    data.routes.length,
                    "Rute tersimpan"
                ],
                [
                    "Rute draf",
                    data.routes.filter(
                        route => route.status === "Draf"
                    ).length,
                    "Belum dipublikasikan"
                ],
                [
                    "Entri halte / arah",
                    data.routes.reduce(
                        (sum, route) =>
                            sum + route.stopIds.length, 0
                    ),
                    "Urutan setiap rute"
                ],
                [
                    "Wilayah",
                    "Banyumas–PBG",
                    "Dua kabupaten"
                ]
            ]} />

            {error && (
                <p className="admin-form-error" role="alert">
                    {error}
                </p>
            )}

            <Panel
                title="Daftar rute"
                description="Data rute perjalanan dari MySQL."
                className="admin-list-panel"
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari kode atau nama rute"
                    />

                    <Filter
                        label="Filter arah"
                        value={direction}
                        onChange={setDirection}
                        options={[
                            ["", "Semua arah"],
                            "Pergi",
                            "Pulang"
                        ]}
                    />

                    <Filter
                        label="Filter status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            ["", "Semua status"],
                            "Draf",
                            "Aktif"
                        ]}
                    />
                </div>

                <DataTable
                    columns={[
                        { key: "code", label: "Kode" },
                        { key: "name", label: "Asal → tujuan" },
                        { key: "count", label: "Titik singgah" },
                        { key: "duration", label: "Durasi" },
                        { key: "status", label: "Status" },
                        { key: "action", label: "Aksi" }
                    ]}
                    rows={results.map(route => ({
                        id: route.id,

                        code: (
                            <strong className="admin-accent">
                                {route.id}
                            </strong>
                        ),

                        name: (
                            <>
                                <strong>{route.name}</strong>
                                <small>
                                    {route.area} · {route.direction}
                                </small>
                            </>
                        ),

                        count: route.stopIds.length + " titik",

                        duration: route.duration
                            ? route.duration + " menit"
                            : "Belum diisi",

                        status: <Badge>{route.status}</Badge>,

                        action: (
                            <div className="admin-inline-actions">
                                <button
                                    className="admin-text-button"
                                    disabled={busy}
                                    onClick={() => guard(
                                        () => setEditing(route)
                                    )}
                                >
                                    Ubah
                                </button>

                                <button
                                    className="admin-text-button"
                                    disabled={
                                        busy ||
                                        ["K1-P", "K1-K"].includes(route.id)
                                    }
                                    onClick={() => guard(
                                        () => deactivate(route)
                                    )}
                                >
                                    Nonaktifkan
                                </button>
                            </div>
                        )
                    }))}
                />

                <TableFooter
                    count={results.length}
                    total={data.routes.length}
                />
            </Panel>

            <Panel
                title="Urutan lengkap titik singgah"
                description="Urutan halte pada setiap rute."
            >
                <div className="admin-full-routes">
                    {data.routes.map(route => (
                        <div key={route.id}>
                            <h3>
                                {route.id} · {route.direction}
                                {" — "}
                                {route.stopIds.length} titik
                            </h3>

                            <ol>
                                {route.stopIds.map((id, index) => (
                                    <li key={id}>
                                        <span>
                                            {index === 0
                                                ? "OD"
                                                : String(index).padStart(2, "0")}
                                        </span>

                                        <span>
                                            {data.stops.find(
                                                stop => stop.id === id
                                            )?.name || id}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    ))}
                </div>
            </Panel>

            <AdminDialog
                open={Boolean(editing)}
                onClose={() => {
                    if (!busy) setEditing(null);
                }}
                requestClose={close => {
                    if (!busy) guard(close);
                }}
                title={editing?.id
                    ? "Ubah rute " + editing.id
                    : "Tambah rute"}
                description="Atur informasi dan urutan halte perjalanan."
            >
                {close => editing && (
                    <RouteEditor
                        key={editing.id || "new"}
                        record={editing}
                        data={data}
                        onDirty={onDirty}
                        busy={busy}
                        onCancel={() => guard(close)}
                        onSave={saveRoute}
                    />
                )}
            </AdminDialog>
        </>
    );
}