const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const fail = (status, message) =>
    Object.assign(new Error(message), { status });

const DAYS = [
    "Senin",
    "Selasa",
    "Rabu",
    "Kamis",
    "Jumat",
    "Sabtu",
    "Minggu"
];


// =====================================
// VALIDASI DATA JADWAL
// =====================================

function validate(body, id) {
    const routeId = String(body.route_id || "").trim();
    const vehicleId = String(body.vehicle_id || "").trim();
    const driverId = Number(body.driver_id);

    const departure = String(body.departure_time || "");
    const arrival = String(body.arrival_time || "");

    const status = body.status || "Draf";

    const days = Array.isArray(body.days)
        ? [...new Set(body.days)]
        : [];

    if (!/^[A-Z0-9][A-Z0-9-]{0,23}$/.test(id)) {
        throw fail(400, "Kode jadwal tidak valid.");
    }

    if (
        !routeId ||
        !vehicleId ||
        !Number.isInteger(driverId) ||
        driverId < 1
    ) {
        throw fail(
            400,
            "Rute, kendaraan, dan sopir wajib dipilih."
        );
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        !timePattern.test(departure) ||
        !timePattern.test(arrival)
    ) {
        throw fail(400, "Format jam tidak valid.");
    }

    if (departure >= arrival) {
        throw fail(
            400,
            "Jam tiba harus setelah jam keberangkatan."
        );
    }

    if (
        days.length === 0 ||
        days.some(day => !DAYS.includes(day))
    ) {
        throw fail(
            400,
            "Pilih minimal satu hari operasional."
        );
    }

    if (!["Draf", "Aktif"].includes(status)) {
        throw fail(400, "Status jadwal tidak valid.");
    }

    return {
        id,
        routeId,
        vehicleId,
        driverId,
        departure,
        arrival,
        status,
        days
    };
}


// =====================================
// MEMBACA DATA JADWAL
// =====================================

async function readSchedules(conn, id) {
    const [rows] = await conn.execute(`
        SELECT
            j.id,
            j.route_id,
            j.vehicle_id,
            j.driver_id,
            j.departure_time,
            j.arrival_time,
            j.status,
            r.name AS route_name,
            k.name AS vehicle_name,
            k.plate_number,
            u.name AS driver_name,
            h.day AS operating_day

        FROM jadwal j

        JOIN rute r
            ON r.id = j.route_id

        JOIN kendaraan k
            ON k.id = j.vehicle_id

        JOIN users u
            ON u.id = j.driver_id

        LEFT JOIN jadwal_hari h
            ON h.schedule_id = j.id

        WHERE j.active = TRUE

        ${id === undefined ? "" : "AND j.id = ?"}

        ORDER BY j.departure_time, j.id, h.day
    `, id === undefined ? [] : [id]);

    const result = new Map();

    for (const row of rows) {
        if (!result.has(row.id)) {
            result.set(row.id, {
                id: row.id,
                route_id: row.route_id,
                vehicle_id: row.vehicle_id,
                driver_id: row.driver_id,
                route_name: row.route_name,
                vehicle_name: row.vehicle_name,
                plate_number: row.plate_number,
                driver_name: row.driver_name,
                departure_time:
                    String(row.departure_time).slice(0, 5),
                arrival_time:
                    String(row.arrival_time).slice(0, 5),
                status: row.status,
                days: []
            });
        }

        if (row.operating_day) {
            result.get(row.id).days.push(
                row.operating_day
            );
        }
    }

    return [...result.values()];
}


// =====================================
// SIMPAN JADWAL DENGAN TRANSAKSI
// =====================================

async function saveSchedule(body, id, editing) {
    const schedule = validate(body, id);

    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        // Periksa rute
        const [routes] = await conn.execute(`
            SELECT id, status
            FROM rute
            WHERE id = ?
            AND active = TRUE
            FOR UPDATE
        `, [schedule.routeId]);

        if (!routes.length) {
            throw fail(
                400,
                "Rute tidak ditemukan atau nonaktif."
            );
        }

        if (
            schedule.status === "Aktif" &&
            routes[0].status !== "Aktif"
        ) {
            throw fail(
                409,
                "Rute masih berstatus draf."
            );
        }

        // Periksa kendaraan
        const [vehicles] = await conn.execute(`
            SELECT id, status
            FROM kendaraan
            WHERE id = ?
            AND active = TRUE
            FOR UPDATE
        `, [schedule.vehicleId]);

        if (!vehicles.length) {
            throw fail(
                400,
                "Kendaraan tidak tersedia."
            );
        }

        if (vehicles[0].status === "Perawatan") {
            throw fail(
                409,
                "Kendaraan sedang dalam perawatan."
            );
        }

        // Periksa akun sopir
        const [drivers] = await conn.execute(`
            SELECT id
            FROM users
            WHERE id = ?
            AND role = 'sopir'
            AND status = 'aktif'
            FOR UPDATE
        `, [schedule.driverId]);

        if (!drivers.length) {
            throw fail(
                400,
                "Akun sopir tidak tersedia atau nonaktif."
            );
        }

        if (editing) {
            const [existing] = await conn.execute(`
                SELECT id
                FROM jadwal
                WHERE id = ?
                AND active = TRUE
                FOR UPDATE
            `, [id]);

            if (!existing.length) {
                throw fail(
                    404,
                    "Jadwal tidak ditemukan."
                );
            }
        }


        // =================================
        // CEK BENTROK JADWAL
        // =================================

        const placeholders = schedule.days
            .map(() => "?")
            .join(",");

        const [conflicts] = await conn.execute(`
            SELECT j.id, j.driver_id, j.vehicle_id

            FROM jadwal j

            JOIN jadwal_hari h
                ON h.schedule_id = j.id

            WHERE j.active = TRUE

            AND j.id != ?

            AND (
                j.driver_id = ?
                OR j.vehicle_id = ?
            )

            AND j.departure_time < ?
            AND j.arrival_time > ?

            AND h.day IN (${placeholders})

            LIMIT 1
            FOR UPDATE
        `, [
            id,
            schedule.driverId,
            schedule.vehicleId,
            schedule.arrival,
            schedule.departure,
            ...schedule.days
        ]);

        if (conflicts.length) {
            const conflict = conflicts[0];

            const reason =
                Number(conflict.driver_id) === schedule.driverId
                    ? "Sopir"
                    : "Kendaraan";

            throw fail(
                409,
                reason +
                " sudah memiliki jadwal pada waktu tersebut."
            );
        }


        // =================================
        // SIMPAN DATA JADWAL
        // =================================

        const values = [
            schedule.routeId,
            schedule.vehicleId,
            schedule.driverId,
            schedule.departure,
            schedule.arrival,
            schedule.status
        ];

        if (editing) {
            await conn.execute(`
                UPDATE jadwal
                SET
                    route_id = ?,
                    vehicle_id = ?,
                    driver_id = ?,
                    departure_time = ?,
                    arrival_time = ?,
                    status = ?
                WHERE id = ?
            `, [...values, id]);

            await conn.execute(`
                DELETE FROM jadwal_hari
                WHERE schedule_id = ?
            `, [id]);

        } else {
            await conn.execute(`
                INSERT INTO jadwal (
                    id,
                    route_id,
                    vehicle_id,
                    driver_id,
                    departure_time,
                    arrival_time,
                    status,
                    active
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, TRUE)
            `, [id, ...values]);
        }


        // SIMPAN HARI OPERASIONAL

        for (const day of schedule.days) {
            await conn.execute(`
                INSERT INTO jadwal_hari (
                    schedule_id,
                    day
                )
                VALUES (?, ?)
            `, [id, day]);
        }

        const [stored] = await readSchedules(conn, id);

        await conn.commit();

        return stored;

    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
}


// =====================================
// READ - DAFTAR JADWAL
// =====================================

router.get("/", handle(async (req, res) => {
    res.json({
        data: await readSchedules(db)
    });
}));


// =====================================
// READ - DETAIL JADWAL
// =====================================

router.get("/:id", handle(async (req, res) => {
    const [schedule] = await readSchedules(
        db,
        req.params.id
    );

    if (!schedule) {
        throw fail(404, "Jadwal tidak ditemukan.");
    }

    res.json({
        data: schedule
    });
}));


// =====================================
// CREATE - TAMBAH JADWAL
// =====================================

router.post("/", handle(async (req, res) => {
    const body = req.body || {};

    const id = String(body.id || "")
        .trim()
        .toUpperCase();

    const schedule = await saveSchedule(
        body,
        id,
        false
    );

    res.status(201).json({
        message: "Jadwal berhasil ditambahkan.",
        data: schedule
    });
}));


// =====================================
// UPDATE - UBAH JADWAL
// =====================================

router.put("/:id", handle(async (req, res) => {
    const body = req.body || {};

    const schedule = await saveSchedule(
        body,
        req.params.id,
        true
    );

    res.json({
        message: "Jadwal berhasil diperbarui.",
        data: schedule
    });
}));


// =====================================
// DELETE - NONAKTIFKAN JADWAL
// =====================================

router.delete("/:id", handle(async (req, res) => {
    const [result] = await db.execute(`
        UPDATE jadwal
        SET active = FALSE
        WHERE id = ?
        AND active = TRUE
    `, [req.params.id]);

    if (!result.affectedRows) {
        throw fail(
            404,
            "Jadwal tidak ditemukan."
        );
    }

    res.json({
        message: "Jadwal berhasil dinonaktifkan."
    });
}));


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {
    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            message: "Kode jadwal sudah digunakan."
        });
    }

    if (err.status) {
        return res.status(err.status).json({
            message: err.message
        });
    }

    next(err);
});

module.exports = router;