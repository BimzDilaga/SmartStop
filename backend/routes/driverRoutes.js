const express = require("express");
const db = require("../db");

const {
    requireAuth,
    requireRole
} = require("../middleware/authMiddleware");

const router = express.Router();

router.use(requireAuth);
router.use(requireRole("sopir"));

router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");

    const origin = req.get("origin");
    const allowedOrigin =
        process.env.FRONTEND_ORIGIN ||
        "http://127.0.0.1:5178";

    if (
        req.method !== "GET" &&
        origin &&
        origin !== allowedOrigin
    ) {
        return res.status(403).json({
            message: "Origin tidak diizinkan."
        });
    }

    next();
});

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const fail = (status, message) =>
    Object.assign(new Error(message), { status });


// =====================================
// DATABASE TRANSACTION
// =====================================

async function transaction(fn) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const result = await fn(connection);

        await connection.commit();

        return result;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}


// =====================================
// TANGGAL OPERASIONAL WIB
// =====================================

async function today(connection = db) {
    const [rows] = await connection.execute(`
        SELECT
            DATE_FORMAT(
                DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR),
                '%Y-%m-%d'
            ) AS service_date,

            ELT(
                WEEKDAY(
                    DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)
                ) + 1,

                'Senin',
                'Selasa',
                'Rabu',
                'Kamis',
                'Jumat',
                'Sabtu',
                'Minggu'
            ) AS day
    `);

    return rows[0];
}


// =====================================
// VALIDASI AKUN SOPIR
// =====================================

async function lockDriver(connection, id) {
    const [rows] = await connection.execute(`
        SELECT id
        FROM users
        WHERE id = ?
        AND role = 'sopir'
        AND status = 'aktif'
        FOR UPDATE
    `, [id]);

    if (!rows.length) {
        throw fail(403, "Akun sopir tidak aktif.");
    }
}


// =====================================
// MENGAMBIL URUTAN HALTE
// =====================================

async function getStops(routeId, connection = db) {
    const [rows] = await connection.execute(`
        SELECT
            h.id,
            h.name,
            h.address,
            h.lat,
            h.lng,
            rh.urutan

        FROM rute_halte rh

        JOIN halte h
            ON h.id = rh.stop_id

        WHERE rh.route_id = ?

        ORDER BY rh.urutan ASC
    `, [routeId]);

    return rows;
}


// =====================================
// QUERY DETAIL PERJALANAN
// =====================================

const tripQuery = `
    SELECT
        p.*,
        r.name AS route_name,
        k.name AS vehicle_name,
        k.plate_number,
        h.name AS last_stop_name

    FROM perjalanan p

    JOIN rute r
        ON r.id = p.route_id

    JOIN kendaraan k
        ON k.id = p.vehicle_id

    LEFT JOIN halte h
        ON h.id = p.last_stop_id
`;

async function findTrip(id, connection = db) {
    const [rows] = await connection.execute(
        tripQuery + " WHERE p.id = ?",
        [id]
    );

    return rows[0] || null;
}

async function lockTrip(connection, id, driverId) {
    const [rows] = await connection.execute(`
        SELECT *
        FROM perjalanan
        WHERE id = ?
        AND driver_id = ?
        FOR UPDATE
    `, [id, driverId]);

    const trip = rows[0];

    if (!trip) {
        throw fail(
            404,
            "Perjalanan tidak ditemukan."
        );
    }

    if (trip.status !== "Berjalan") {
        throw fail(
            409,
            "Perjalanan sudah selesai."
        );
    }

    return trip;
}


// =====================================
// READ - JADWAL TUGAS HARI INI
// =====================================

router.get("/jadwal", handle(async (req, res) => {
    const date = await today();

    const [rows] = await db.execute(`
        SELECT
            j.id,
            j.route_id,
            j.vehicle_id,
            r.name AS route_name,
            k.name AS vehicle_name,
            k.plate_number,

            TIME_FORMAT(
                j.departure_time,
                '%H:%i'
            ) AS departure_time,

            TIME_FORMAT(
                j.arrival_time,
                '%H:%i'
            ) AS arrival_time,

            p.id AS trip_id,
            p.status AS trip_status

        FROM jadwal j

        JOIN jadwal_hari jh
            ON jh.schedule_id = j.id

        JOIN rute r
            ON r.id = j.route_id

        JOIN kendaraan k
            ON k.id = j.vehicle_id

        LEFT JOIN perjalanan p
            ON p.schedule_id = j.id
            AND p.service_date = ?

        WHERE j.driver_id = ?
        AND j.active = TRUE
        AND j.status = 'Aktif'
        AND jh.day = ?

        ORDER BY j.departure_time ASC
    `, [
        date.service_date,
        req.user.id,
        date.day
    ]);

    res.json({
        service_date: date.service_date,
        day: date.day,
        data: rows
    });
}));


// =====================================
// READ - DETAIL JADWAL DAN RUTE
// =====================================

router.get("/jadwal/:id", handle(async (req, res) => {

    const [rows] = await db.execute(`
        SELECT
            j.*,
            r.name AS route_name,
            k.name AS vehicle_name,
            k.plate_number

        FROM jadwal j

        JOIN rute r
            ON r.id = j.route_id

        JOIN kendaraan k
            ON k.id = j.vehicle_id

        WHERE j.id = ?
        AND j.driver_id = ?
        AND j.active = TRUE
        AND j.status = 'Aktif'
    `, [
        req.params.id,
        req.user.id
    ]);

    if (!rows.length) {
        throw fail(
            404,
            "Jadwal tugas tidak ditemukan."
        );
    }

    const schedule = rows[0];

    const [days] = await db.execute(`
        SELECT day
        FROM jadwal_hari
        WHERE schedule_id = ?
    `, [schedule.id]);

    const stops = await getStops(schedule.route_id);

    res.json({
        data: {
            ...schedule,
            days: days.map(item => item.day),
            stops
        }
    });
}));


// =====================================
// READ - RIWAYAT PERJALANAN
// =====================================

router.get("/perjalanan", handle(async (req, res) => {

    const [rows] = await db.execute(
        tripQuery + `
            WHERE p.driver_id = ?

            ORDER BY
                FIELD(p.status, 'Berjalan', 'Selesai'),
                p.started_at DESC,
                p.id DESC

            LIMIT 50
        `,
        [req.user.id]
    );

    res.json({
        data: rows
    });
}));


// =====================================
// CREATE - MULAI PERJALANAN
// =====================================

router.post("/perjalanan/mulai", handle(async (req, res) => {

    const scheduleId = String(
        req.body?.schedule_id || ""
    ).trim().toUpperCase();

    if (!scheduleId) {
        throw fail(
            400,
            "Kode jadwal wajib diisi."
        );
    }

    const stored = await transaction(async connection => {

        await lockDriver(
            connection,
            req.user.id
        );

        const date = await today(connection);

        const [schedules] = await connection.execute(`
            SELECT *
            FROM jadwal

            WHERE id = ?
            AND driver_id = ?
            AND active = TRUE
            AND status = 'Aktif'

            FOR UPDATE
        `, [
            scheduleId,
            req.user.id
        ]);

        const schedule = schedules[0];

        if (!schedule) {
            throw fail(
                404,
                "Jadwal aktif tidak ditemukan."
            );
        }

        const [days] = await connection.execute(`
            SELECT day
            FROM jadwal_hari

            WHERE schedule_id = ?
            AND day = ?
        `, [
            schedule.id,
            date.day
        ]);

        if (!days.length) {
            throw fail(
                409,
                "Jadwal tidak berlaku pada hari ini."
            );
        }

        const [vehicles] = await connection.execute(`
            SELECT *
            FROM kendaraan

            WHERE id = ?

            FOR UPDATE
        `, [schedule.vehicle_id]);

        const vehicle = vehicles[0];

        if (
            !vehicle ||
            !vehicle.active ||
            vehicle.status !== "Tersedia"
        ) {
            throw fail(
                409,
                "Kendaraan tidak tersedia."
            );
        }

        const [routes] = await connection.execute(`
            SELECT id
            FROM rute

            WHERE id = ?
            AND active = TRUE
            AND status = 'Aktif'

            FOR UPDATE
        `, [schedule.route_id]);

        if (!routes.length) {
            throw fail(
                409,
                "Rute belum aktif."
            );
        }

        const [existing] = await connection.execute(`
            SELECT id
            FROM perjalanan

            WHERE status = 'Berjalan'

            AND (
                driver_id = ?
                OR vehicle_id = ?
            )

            LIMIT 1

            FOR UPDATE
        `, [
            req.user.id,
            schedule.vehicle_id
        ]);

        if (existing.length) {
            throw fail(
                409,
                "Sopir atau kendaraan masih memiliki perjalanan aktif."
            );
        }

        const stops = await getStops(
            schedule.route_id,
            connection
        );

        if (stops.length < 2) {
            throw fail(
                409,
                "Rute belum memiliki halte yang lengkap."
            );
        }

        const [result] = await connection.execute(`
            INSERT INTO perjalanan (
                schedule_id,
                route_id,
                vehicle_id,
                driver_id,
                service_date,
                status,
                last_stop_id,
                started_at
            )

            VALUES (
                ?, ?, ?, ?, ?,
                'Berjalan',
                ?,
                NOW()
            )
        `, [
            schedule.id,
            schedule.route_id,
            schedule.vehicle_id,
            req.user.id,
            date.service_date,
            stops[0].id
        ]);

        await connection.execute(`
            UPDATE kendaraan
            SET status = 'Beroperasi'
            WHERE id = ?
        `, [schedule.vehicle_id]);

        return findTrip(
            result.insertId,
            connection
        );
    });

    res.status(201).json({
        message: "Perjalanan berhasil dimulai.",
        data: stored
    });
}));


// =====================================
// UPDATE - POSISI HALTE TERAKHIR
// =====================================

router.put(
    "/perjalanan/:id/halte",

    handle(async (req, res) => {

        const stopId = String(
            req.body?.stop_id || ""
        ).trim().toUpperCase();

        if (!stopId) {
            throw fail(
                400,
                "Kode halte wajib diisi."
            );
        }

        const stored = await transaction(async connection => {

            await lockDriver(
                connection,
                req.user.id
            );

            const trip = await lockTrip(
                connection,
                req.params.id,
                req.user.id
            );

            await connection.execute(`
                SELECT id
                FROM rute
                WHERE id = ?
                FOR UPDATE
            `, [trip.route_id]);

            const stops = await getStops(
                trip.route_id,
                connection
            );

            const current = stops.find(
                stop => stop.id === trip.last_stop_id
            );

            const next = stops.find(
                stop => stop.id === stopId
            );

            if (!next) {
                throw fail(
                    400,
                    "Halte tidak termasuk dalam rute perjalanan."
                );
            }

            if (trip.last_stop_id && !current) {
                throw fail(
                    409,
                    "Data halte perjalanan telah berubah."
                );
            }

            if (
                current &&
                next.urutan < current.urutan
            ) {
                throw fail(
                    409,
                    "Posisi halte tidak boleh mundur."
                );
            }

            await connection.execute(`
                UPDATE perjalanan

                SET last_stop_id = ?

                WHERE id = ?
            `, [
                next.id,
                trip.id
            ]);

            return findTrip(
                trip.id,
                connection
            );
        });

        res.json({
            message: "Posisi halte berhasil diperbarui.",
            data: stored
        });
    })
);


// =====================================
// UPDATE - SELESAIKAN PERJALANAN
// =====================================

router.put(
    "/perjalanan/:id/selesai",

    handle(async (req, res) => {

        const stored = await transaction(async connection => {

            await lockDriver(
                connection,
                req.user.id
            );

            const trip = await lockTrip(
                connection,
                req.params.id,
                req.user.id
            );

            await connection.execute(`
                SELECT id
                FROM kendaraan
                WHERE id = ?
                FOR UPDATE
            `, [trip.vehicle_id]);

            await connection.execute(`
                SELECT id
                FROM rute
                WHERE id = ?
                FOR UPDATE
            `, [trip.route_id]);

            const stops = await getStops(
                trip.route_id,
                connection
            );

            const lastStop = stops.at(-1);

            if (
                !lastStop ||
                trip.last_stop_id !== lastStop.id
            ) {
                throw fail(
                    409,
                    "Perjalanan belum mencapai halte tujuan akhir."
                );
            }

            await connection.execute(`
                UPDATE perjalanan

                SET
                    status = 'Selesai',
                    finished_at = NOW()

                WHERE id = ?
            `, [trip.id]);

            await connection.execute(`
                UPDATE kendaraan

                SET status = 'Tersedia'

                WHERE id = ?
                AND active = TRUE
                AND status = 'Beroperasi'
            `, [trip.vehicle_id]);

            return findTrip(
                trip.id,
                connection
            );
        });

        res.json({
            message: "Perjalanan berhasil diselesaikan.",
            data: stored
        });
    })
);


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {

    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            message:
                "Jadwal tersebut sudah dijalankan pada tanggal ini."
        });
    }

    if (
        err.code === "ER_LOCK_DEADLOCK" ||
        err.code === "ER_LOCK_WAIT_TIMEOUT"
    ) {
        return res.status(409).json({
            message:
                "Data sedang digunakan. Silakan coba kembali."
        });
    }

    if (err.status) {
        return res.status(err.status).json({
            message: err.message
        });
    }

    console.error("Driver API error:", err);

    res.status(500).json({
        message: "Terjadi kesalahan pada server."
    });
});

module.exports = router;