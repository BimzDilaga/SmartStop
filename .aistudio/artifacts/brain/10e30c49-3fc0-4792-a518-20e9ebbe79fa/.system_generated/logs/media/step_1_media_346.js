const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);


// =====================================
// STATISTIK DASHBOARD ADMIN
// =====================================

router.get("/", handle(async (req, res) => {

    const [rows] = await db.execute(`
        SELECT

            (
                SELECT COUNT(*)
                FROM users
                WHERE role = 'penumpang'
                AND status = 'aktif'
            ) AS total_passengers,

            (
                SELECT COUNT(*)
                FROM users
                WHERE role = 'sopir'
                AND status = 'aktif'
            ) AS active_drivers,

            (
                SELECT COUNT(*)
                FROM users
                WHERE role = 'penumpang'
                AND status = 'menunggu_verifikasi'
            ) AS pending_passengers,

            (
                SELECT COUNT(*)
                FROM halte
                WHERE active = TRUE
            ) AS total_stops,

            (
                SELECT COUNT(*)
                FROM halte
                WHERE active = TRUE
                AND verified = TRUE
            ) AS verified_stops,

            (
                SELECT COUNT(*)
                FROM rute
                WHERE active = TRUE
            ) AS total_routes,

            (
                SELECT COUNT(*)
                FROM rute
                WHERE active = TRUE
                AND status = 'Aktif'
            ) AS active_routes,

            (
                SELECT COUNT(*)
                FROM kendaraan
                WHERE active = TRUE
            ) AS total_vehicles,

            (
                SELECT COUNT(*)
                FROM kendaraan
                WHERE active = TRUE
                AND status = 'Tersedia'
            ) AS available_vehicles,

            (
                SELECT COUNT(*)
                FROM kendaraan
                WHERE active = TRUE
                AND status = 'Beroperasi'
            ) AS operating_vehicles,

            (
                SELECT COUNT(*)
                FROM kendaraan
                WHERE active = TRUE
                AND status = 'Perawatan'
            ) AS maintenance_vehicles,

            (
                SELECT COUNT(*)
                FROM jadwal
                WHERE active = TRUE
            ) AS total_schedules,

            (
                SELECT COUNT(*)
                FROM jadwal
                WHERE active = TRUE
                AND status = 'Aktif'
            ) AS active_schedules,

            (
                SELECT COUNT(*)
                FROM jadwal
                WHERE active = TRUE
                AND status = 'Draf'
            ) AS draft_schedules,

            (
                SELECT COUNT(*)
                FROM informasi
                WHERE active = TRUE
                AND status = 'Dipublikasikan'
            ) AS published_information,

            (
                SELECT COUNT(*)
                FROM informasi
                WHERE active = TRUE
                AND status = 'Draf'
            ) AS draft_information,

            (
                SELECT COUNT(*)
                FROM masukan
                WHERE active = TRUE
            ) AS total_feedback,

            (
                SELECT COUNT(*)
                FROM masukan
                WHERE active = TRUE
                AND status = 'Baru'
            ) AS new_feedback,

            (
                SELECT COUNT(*)
                FROM masukan
                WHERE active = TRUE
                AND status = 'Diproses'
            ) AS processing_feedback,

            (
                SELECT COUNT(*)
                FROM masukan
                WHERE active = TRUE
                AND status = 'Ditanggapi'
            ) AS answered_feedback
    `);


    // =================================
    // MASUKAN TERBARU
    // =================================

    const [feedback] = await db.execute(`
        SELECT
            m.id,
            u.name AS sender_name,
            m.subject,
            m.category,
            m.message,
            m.status,
            m.created_at

        FROM masukan m

        JOIN users u
            ON u.id = m.user_id

        WHERE m.active = TRUE

        ORDER BY m.created_at DESC, m.id DESC

        LIMIT 5
    `);


    // =================================
    // JADWAL YANG TERAKHIR DIPERBARUI
    // =================================

    const [schedules] = await db.execute(`
        SELECT
            j.id,
            r.name AS route_name,
            k.name AS vehicle_name,
            u.name AS driver_name,
            j.departure_time,
            j.arrival_time,
            j.status

        FROM jadwal j

        JOIN rute r
            ON r.id = j.route_id

        JOIN kendaraan k
            ON k.id = j.vehicle_id

        JOIN users u
            ON u.id = j.driver_id

        WHERE j.active = TRUE

        ORDER BY j.updated_at DESC, j.id

        LIMIT 5
    `);


    // =================================
    // INFORMASI TARIF
    // =================================

    const [fares] = await db.execute(`
        SELECT category, nominal
        FROM tarif
        ORDER BY FIELD(
            category,
            'umum',
            'pelajar',
            'mahasiswa'
        )
    `);


    // =================================
    // RESPONSE API
    // =================================

    const statistics = Object.fromEntries(
        Object.entries(rows[0]).map(
            ([key, value]) => [
                key,
                Number(value)
            ]
        )
    );

    res.json({
        data: {
            statistics,
            recent_feedback: feedback,
            recent_schedules: schedules,
            fares
        }
    });

}));

module.exports = router;