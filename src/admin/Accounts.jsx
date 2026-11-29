import React, { useEffect, useState } from "react";

import { smartStopApi } from "../services/smartstopApi.js";

import {
    Stats,
    Panel,
    Search,
    Filter,
    DataTable,
    Field
} from "./ui.jsx";

const api = smartStopApi.admin.users;

const emptyForm = {
    name: "",
    email: "",
    phone: "",
    password: ""
};

export default function AccountsPage({ notify }) {
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState("");
    const [role, setRole] = useState("semua");

    const [form, setForm] = useState(emptyForm);
    const [editing, setEditing] = useState(null);
    const [formOpen, setFormOpen] = useState(false);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    // READ: mengambil akun dari database
    async function loadUsers() {
        setLoading(true);
        setError("");

        try {
            const data = await api.list();
            setUsers(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadUsers();
    }, []);

    function changeForm(key, value) {
        setForm(current => ({
            ...current,
            [key]: value
        }));
    }

    function openCreate() {
        setEditing(null);
        setForm({ ...emptyForm });
        setError("");
        setFormOpen(true);
    }

    function openEdit(user) {
        setEditing(user.id);

        setForm({
            name: user.name,
            email: user.email,
            phone: user.phone || "",
            password: ""
        });

        setError("");
        setFormOpen(true);
    }

    function closeForm() {
        setFormOpen(false);
        setEditing(null);
        setForm({ ...emptyForm });
    }

    // CREATE dan UPDATE
    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setBusy(true);

        try {
            if (editing !== null) {
                await api.update(editing, {
                    name: form.name,
                    phone: form.phone
                });

                notify("Data akun berhasil diperbarui.");
            } else {
                await api.create({
                    name: form.name,
                    email: form.email,
                    phone: form.phone,
                    password: form.password,
                    role: "sopir"
                });

                notify("Akun sopir berhasil dibuat.");
            }

            closeForm();
            await loadUsers();

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    // DELETE: menonaktifkan akun
    async function deactivate(user) {
        const confirmed = window.confirm(
            `Nonaktifkan akun ${user.name}?`
        );

        if (!confirmed) return;

        setBusy(true);
        setError("");

        try {
            await api.remove(user.id);

            notify("Akun berhasil dinonaktifkan.");

            await loadUsers();

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    const filtered = users.filter(user => {
        const keyword = search.toLowerCase();

        const matchesSearch =
            `${user.name} ${user.email} ${user.phone || ""}`
                .toLowerCase()
                .includes(keyword);

        const matchesRole =
            role === "semua" || user.role === role;

        return matchesSearch && matchesRole;
    });

    const columns = [
        { key: "name", label: "Nama" },
        { key: "email", label: "Email" },
        { key: "phone", label: "Nomor Telepon" },
        { key: "role", label: "Role" },
        { key: "category", label: "Kategori" },
        { key: "status", label: "Status" },
        { key: "actions", label: "Aksi" }
    ];

    const rows = filtered.map(user => ({
        id: user.id,
        name: <strong>{user.name}</strong>,
        email: user.email,
        phone: user.phone || "-",
        role: user.role,
        category: user.role === "sopir"
            ? "-"
            : user.category,

        status: (
            <span className={
                "admin-badge " +
                (user.status === "aktif"
                    ? "green"
                    : "amber")
            }>
                {user.status}
            </span>
        ),

        actions: (
            <div className="admin-inline-actions">
                <button
                    className="admin-button secondary"
                    disabled={busy}
                    onClick={() => openEdit(user)}
                >
                    Edit
                </button>

                <button
                    className="admin-button secondary"
                    disabled={
                        busy || user.status === "nonaktif"
                    }
                    onClick={() => deactivate(user)}
                >
                    Nonaktifkan
                </button>
            </div>
        )
    }));

    return (
        <>
            <div className="admin-page-heading">
                <div>
                    <h1 tabIndex={-1}>Kelola Akun</h1>
                    <p>
                        Kelola akun penumpang dan sopir
                        SmartStop.
                    </p>
                </div>

                <button
                    className="admin-button"
                    disabled={busy}
                    onClick={openCreate}
                >
                    + Tambah Sopir
                </button>
            </div>

            <Stats items={[
                [
                    "Total Penumpang",
                    users.filter(
                        u => u.role === "penumpang"
                    ).length,
                    "Akun penumpang terdaftar"
                ],
                [
                    "Total Sopir",
                    users.filter(
                        u => u.role === "sopir"
                    ).length,
                    "Akun sopir terdaftar"
                ],
                [
                    "Akun Aktif",
                    users.filter(
                        u => u.status === "aktif"
                    ).length,
                    "Akun dapat login"
                ],
                [
                    "Akun Nonaktif",
                    users.filter(
                        u => u.status === "nonaktif"
                    ).length,
                    "Akun dinonaktifkan"
                ]
            ]} />

            {error && (
                <div className="admin-demo-notice" role="alert">
                    {error}
                </div>
            )}

            {formOpen && (
                <Panel
                    title={
                        editing !== null
                            ? "Edit Akun"
                            : "Tambah Akun Sopir"
                    }
                >
                    <form onSubmit={handleSubmit}>

                        <Field label="Nama Lengkap">
                            <input
                                value={form.name}
                                onChange={e => changeForm(
                                    "name", e.target.value
                                )}
                                maxLength={100}
                                required
                            />
                        </Field>

                        <Field label="Email">
                            <input
                                type="email"
                                value={form.email}
                                onChange={e => changeForm(
                                    "email", e.target.value
                                )}
                                readOnly={editing !== null}
                                required
                            />
                        </Field>

                        <Field label="Nomor Telepon">
                            <input
                                type="tel"
                                value={form.phone}
                                onChange={e => changeForm(
                                    "phone", e.target.value
                                )}
                                maxLength={20}
                            />
                        </Field>

                        {editing === null && (
                            <Field label="Password Sopir">
                                <input
                                    type="password"
                                    value={form.password}
                                    onChange={e => changeForm(
                                        "password",
                                        e.target.value
                                    )}
                                    minLength={8}
                                    autoComplete="new-password"
                                    required
                                />
                            </Field>
                        )}

                        <div className="admin-form-actions">
                            <button
                                type="button"
                                className="admin-button secondary"
                                disabled={busy}
                                onClick={closeForm}
                            >
                                Batal
                            </button>

                            <button
                                className="admin-button"
                                type="submit"
                                disabled={busy}
                            >
                                {busy
                                    ? "Menyimpan..."
                                    : "Simpan"}
                            </button>
                        </div>

                    </form>
                </Panel>
            )}

            <Panel
                title="Daftar Akun"
                description="Data langsung dari database MySQL."
            >
                <div className="admin-filters">
                    <Search
                        value={search}
                        onChange={setSearch}
                        placeholder="Cari nama atau email..."
                    />

                    <Filter
                        label="Jenis akun"
                        value={role}
                        onChange={setRole}
                        options={[
                            ["semua", "Semua Akun"],
                            ["penumpang", "Penumpang"],
                            ["sopir", "Sopir"]
                        ]}
                    />

                    <button
                        className="admin-button secondary"
                        disabled={loading || busy}
                        onClick={loadUsers}
                    >
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p>Memuat data akun...</p>
                ) : (
                    <DataTable
                        columns={columns}
                        rows={rows}
                        empty="Tidak ada akun ditemukan."
                    />
                )}
            </Panel>
        </>
    );
}