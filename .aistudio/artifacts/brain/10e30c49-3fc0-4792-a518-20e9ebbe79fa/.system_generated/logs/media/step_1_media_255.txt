import React, { useEffect, useState } from "react";

import {
    PageHeading,
    Panel,
    Stats,
    Badge,
    DataTable
} from "./ui.jsx";

const BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:5000/api"
).replace(/\/+$/, "");

export async function getDashboard() {
    const response = await fetch(
        BASE_URL + "/admin/dashboard",
        {
            credentials: "include",
            cache: "no-store"
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "Gagal mengambil data dashboard."
        );
    }

    return result.data;
}

function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(value);
}

function formatTime(value) {
    return String(value || "").slice(0, 5) || "-";
}

const categories = {
    umum: "Penumpang Umum",
    pelajar: "Pelajar",
    mahasiswa: "Mahasiswa"
};

export default function DashboardPage({
    navigate,
    notify
}) {
    const [dashboard, setDashboard] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // =====================================
    // MENGAMBIL DATA DASHBOARD
    // =====================================

    async function loadDashboard() {
        setLoading(true);
        setError("");

        try {
            const result = await getDashboard();

            setDashboard(result);

        } catch (err) {
            setError(err.message);
            notify(err.message, "error");

        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadDashboard();
    }, []);

    const stats = dashboard?.statistics || {};
    const schedules = dashboard?.recent_schedules || [];
    const feedback = dashboard?.recent_feedback || [];
    const fares = dashboard?.fares || [];

    return (
        <>
            <PageHeading
                title="Dashboard Operasional"
                description="Ringkasan data operasional SmartStop."
                action={
                    <button
                        className="admin-button secondary"
                        disabled={loading}
                        onClick={loadDashboard}
                    >
                        {loading
                            ? "Memuat..."
                            : "Refresh data"}
                    </button>
                }
            />

            {error && (
                <p className="admin-form-error" role="alert">
                    {error}
                </p>
            )}

            {loading && !dashboard && (
                <p>Memuat statistik dari MySQL...</p>
            )}

            {dashboard && (
                <>
                    <Stats items={[
                        [
                            "Penumpang aktif",
                            stats.total_passengers,
                            "Akun penumpang aktif"
                        ],
                        [
                            "Sopir aktif",
                            stats.active_drivers,
                            "Akun pengemudi aktif"
                        ],
                        [
                            "Total armada",
                            stats.total_vehicles,
                            "Kendaraan terdaftar"
                        ],
                        [
                            "Titik singgah",
                            stats.total_stops,
                            "Halte aktif"
                        ],
                        [
                            "Total rute",
                            stats.total_routes,
                            stats.active_routes + " rute aktif"
                        ],
                        [
                            "Jadwal aktif",
                            stats.active_schedules,
                            stats.draft_schedules + " jadwal draf"
                        ],
                        [
                            "Informasi terpublikasi",
                            stats.published_information,
                            "Pengumuman terpublikasi"
                        ],
                        [
                            "Masukan baru",
                            stats.new_feedback,
                            "Menunggu peninjauan"
                        ]
                    ]} />

                    <div className="admin-two-columns even">

                        <Panel title="Ringkasan armada">
                            {[
                                [
                                    "Tersedia",
                                    stats.available_vehicles,
                                    "#16a34a"
                                ],
                                [
                                    "Beroperasi",
                                    stats.operating_vehicles,
                                    "#2148e0"
                                ],
                                [
                                    "Perawatan",
                                    stats.maintenance_vehicles,
                                    "#d97706"
                                ]
                            ].map(([label, count, color]) => (
                                <div
                                    key={label}
                                    style={{ marginBottom: 20 }}
                                >
                                    <div style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        marginBottom: 8
                                    }}>
                                        <span>{label}</span>
                                        <strong>{count}</strong>
                                    </div>

                                    <div style={{
                                        height: 9,
                                        borderRadius: 10,
                                        background: "#eaf0f8",
                                        overflow: "hidden"
                                    }}>
                                        <div style={{
                                            width: (
                                                stats.total_vehicles
                                                    ? count / stats.total_vehicles * 100
                                                    : 0
                                            ) + "%",
                                            height: "100%",
                                            borderRadius: 10,
                                            background: color
                                        }} />
                                    </div>
                                </div>
                            ))}

                            <button
                                className="admin-button secondary full"
                                onClick={() => navigate("kendaraan")}
                            >
                                Kelola kendaraan
                            </button>
                        </Panel>

                        <Panel title="Akses cepat">
                            <div className="admin-quick-links">
                                {[
                                    [
                                        "jadwal",
                                        "Kelola jadwal",
                                        "Atur jadwal keberangkatan bus"
                                    ],
                                    [
                                        "rute",
                                        "Kelola rute",
                                        "Atur jalur perjalanan"
                                    ],
                                    [
                                        "halte",
                                        "Kelola titik singgah",
                                        "Perbarui informasi halte"
                                    ],
                                    [
                                        "akun",
                                        "Kelola akun",
                                        "Kelola penumpang dan sopir"
                                    ],
                                    [
                                        "informasi",
                                        "Informasi layanan",
                                        "Buat pengumuman pengguna"
                                    ]
                                ].map(([page, title, description]) => (
                                    <button
                                        key={page}
                                        onClick={() => navigate(page)}
                                    >
                                        <strong>{title}</strong>
                                        <span>{description}</span>
                                    </button>
                                ))}
                            </div>
                        </Panel>
                    </div>

                    {/* JADWAL TERBARU */}

                    <Panel
                        title="Jadwal terakhir diperbarui"
                        description="Ringkasan lima jadwal terbaru diperbarui."
                    >
                        <DataTable
                            columns={[
                                { key: "code", label: "Kode" },
                                { key: "route", label: "Rute" },
                                { key: "vehicle", label: "Kendaraan" },
                                { key: "driver", label: "Sopir" },
                                { key: "time", label: "Waktu" },
                                { key: "status", label: "Status" }
                            ]}
                            rows={schedules.map(item => ({
                                id: item.id,

                                code: (
                                    <strong className="admin-accent">
                                        {item.id}
                                    </strong>
                                ),

                                route: item.route_name,

                                vehicle: item.vehicle_name,

                                driver: item.driver_name,

                                time:
                                    formatTime(item.departure_time) +
                                    " – " +
                                    formatTime(item.arrival_time),

                                status: (
                                    <Badge>{item.status}</Badge>
                                )
                            }))}
                        />

                        <button
                            className="admin-button secondary"
                            style={{ marginTop: 20 }}
                            onClick={() => navigate("jadwal")}
                        >
                            Lihat semua jadwal
                        </button>
                    </Panel>

                    {/* TARIF PERJALANAN */}

                    <Panel
                        title="Tarif perjalanan"
                        description="Tarif yang tersimpan dalam database."
                    >
                        <Stats items={fares.map(fare => [
                            categories[fare.category],
                            rupiah(fare.nominal),
                            "Per perjalanan"
                        ])} />

                        <button
                            className="admin-button secondary"
                            onClick={() => navigate("tarif")}
                        >
                            Kelola tarif
                        </button>
                    </Panel>

                    {/* MASUKAN PENUMPANG */}

                    <Panel
                        title="Masukan terbaru"
                        description={
                            stats.new_feedback +
                            " masukan baru menunggu peninjauan."
                        }
                    >
                        {feedback.length === 0 ? (
                            <p>Belum ada masukan penumpang.</p>
                        ) : (
                            <div className="admin-feedback-cards">
                                {feedback.map(item => (
                                    <article key={item.id}>
                                        <div>
                                            <strong>
                                                {item.sender_name}
                                            </strong>

                                            <Badge>{item.status}</Badge>
                                        </div>

                                        <p>{item.category}</p>

                                        <strong>{item.subject}</strong>

                                        <p>{item.message}</p>

                                        <button
                                            className="admin-button secondary"
                                            onClick={() => navigate("masukan")}
                                        >
                                            Tinjau masukan
                                        </button>
                                    </article>
                                ))}
                            </div>
                        )}

                        <button
                            className="admin-button secondary"
                            style={{ marginTop: 20 }}
                            onClick={() => navigate("masukan")}
                        >
                            Lihat semua masukan
                        </button>
                    </Panel>
                </>
            )}
        </>
    );
}