const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const fail = (status, message) =>
    Object.assign(new Error(message), { status });


// =====================================
// VALIDASI DATA RUTE
// =====================================

function validate(body, id) {
    const name = typeof body.name === "string"
        ? body.name.trim() : "";

    const area = typeof body.area === "string"
        ? body.area.trim() : "";

    if (
        typeof id !== "string" ||
        !/^[A-Z0-9][A-Z0-9-]{0,23}$/.test(id)
    ) {
        throw fail(400, "Kode rute tidak valid.");
    }

    if (
        !name || name.length > 100 ||
        !area || area.length > 100
    ) {
        throw fail(
            400,
            "Nama dan wilayah rute wajib diisi, maksimal 100 karakter."
        );
    }

    if (!["Pergi", "Pulang"].includes(body.direction)) {
        throw fail(400, "Arah perjalanan tidak valid.");
    }

    const duration =
        body.duration === "" || body.duration == null
            ? null
            : Number(body.duration);

    if (
        duration !== null &&
        (
            !Number.isInteger(duration) ||
            duration < 1 ||
            duration > 1440
        )
    ) {
        throw fail(
            400,
            "Durasi harus antara 1 dan 1440 menit."
        );
    }
if (
    body.status != null &&
    !["Draf", "Aktif"].includes(body.status)
) {
    throw fail(400, "Status rute tidak valid.");
}
    const stopIds = body.stopIds;

    if (
        !Array.isArray(stopIds) ||
        stopIds.length < 2 ||
        stopIds.length > 500 ||
        stopIds.some(
            s => typeof s !== "string" ||
            !s.length || s.length > 24
        ) ||
        new Set(
            stopIds.map(s => s.toUpperCase())
        ).size !== stopIds.length
    ) {
        throw fail(
            400,
            "Pilih minimal dua halte berbeda dengan urutan yang valid."
        );
    }

    return {
        id,
        name,
        area,
        direction: body.direction,
        duration,
        status: body.status || "Draf",
        stopIds
    };
}


// =====================================
// MEMBACA DATA RUTE DAN HALTE
// =====================================

async function readRoutes(conn, id) {
    const [rows] = await conn.execute(`
        SELECT
            r.id,
            r.name,
            r.area,
            r.direction,
            r.duration,
            r.status,
            rh.stop_id
        FROM rute r
        LEFT JOIN rute_halte rh
            ON rh.route_id = r.id
        WHERE r.active = TRUE
        ${id === undefined ? "" : "AND r.id = ?"}
        ORDER BY r.id, rh.urutan
    `, id === undefined ? [] : [id]);

    const result = new Map();

    for (const row of rows) {
        if (!result.has(row.id)) {
            result.set(row.id, {
                id: row.id,
                name: row.name,
                area: row.area,
                direction: row.direction,
                duration: row.duration ?? "",
                status: row.status,
                stopIds: []
            });
        }

        if (row.stop_id !== null) {
            result.get(row.id).stopIds.push(row.stop_id);
        }
    }

    return [...result.values()];
}


// =====================================
// TRANSAKSI DATABASE
// =====================================

async function transaction(fn) {
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        const result = await fn(conn);

        await conn.commit();

        return result;

    } catch (error) {
        await conn.rollback();
        throw error;

    } finally {
        conn.release();
    }
}


// =====================================
// MENYIMPAN DAN MEMPERBARUI RUTE
// =====================================

async function saveRoute(body, id, editing) {
    const route = validate(body, id);

    return transaction(async conn => {

        if (editing) {
            const [rows] = await conn.execute(`
                SELECT id
                FROM rute
                WHERE id = ?
                AND active = TRUE
                FOR UPDATE
            `, [id]);

            if (!rows.length) {
                throw fail(404, "Rute tidak ditemukan.");
            }
        }
if (editing && route.status === "Draf") {
    const [schedules] = await conn.execute(`
        SELECT id
        FROM jadwal
        WHERE route_id = ?
        AND active = TRUE
        AND status = 'Aktif'
        LIMIT 1
        FOR UPDATE
    `, [id]);

    if (schedules.length > 0) {
        throw fail(
            409,
            "Rute masih digunakan oleh jadwal aktif."
        );
    }
}
        const placeholders = route.stopIds
            .map(() => "?")
            .join(",");

        const [stops] = await conn.execute(`
            SELECT id
            FROM halte
            WHERE active = TRUE
            AND id IN (${placeholders})
            FOR UPDATE
        `, route.stopIds);

        if (
            stops.length !== route.stopIds.length ||
            route.stopIds.some(
                id => !stops.some(stop => stop.id === id)
            )
        ) {
            throw fail(
                400,
                "Ada halte yang tidak ditemukan atau sudah nonaktif."
            );
        }

        const values = [
            route.name,
            route.area,
            route.direction,
            route.duration,
            route.status
        ];

        if (editing) {
            await conn.execute(`
                UPDATE rute
                SET
                    name = ?,
                    area = ?,
                    direction = ?,
                    duration = ?,
                    status = ?
                WHERE id = ?
            `, [...values, id]);

            await conn.execute(`
                DELETE FROM rute_halte
                WHERE route_id = ?
            `, [id]);

        } else {
            await conn.execute(`
                INSERT INTO rute (
                    id,
                    name,
                    area,
                    direction,
                    duration,
                    status,
                    active
                )
                VALUES (?, ?, ?, ?, ?, ?, TRUE)
            `, [id, ...values]);
        }

        for (let i = 0; i < route.stopIds.length; i++) {
            await conn.execute(`
                INSERT INTO rute_halte (
                    route_id,
                    stop_id,
                    urutan
                )
                VALUES (?, ?, ?)
            `, [
                id,
                route.stopIds[i],
                i + 1
            ]);
        }

        return (await readRoutes(conn, id))[0];
    });
}


// =====================================
// READ - DAFTAR RUTE
// =====================================

router.get("/", handle(async (req, res) => {
    res.json({
        data: await readRoutes(db)
    });
}));


// =====================================
// READ - DETAIL RUTE
// =====================================

router.get("/:id", handle(async (req, res) => {
    const [route] = await readRoutes(
        db,
        req.params.id
    );

    if (!route) {
        throw fail(404, "Rute tidak ditemukan.");
    }

    res.json({
        data: route
    });
}));


// =====================================
// CREATE - TAMBAH RUTE
// =====================================

router.post("/", handle(async (req, res) => {
    const body = req.body || {};

    const route = await saveRoute(
        body,
        body.id,
        false
    );

    res.status(201).json({
        message: "Rute berhasil ditambahkan",
        data: route
    });
}));


// =====================================
// UPDATE - EDIT RUTE
// =====================================

router.put("/:id", handle(async (req, res) => {
    const body = req.body || {};

    if (
        body.id != null &&
        body.id !== req.params.id
    ) {
        throw fail(
            400,
            "Kode rute tidak dapat diubah."
        );
    }

    const route = await saveRoute(
        body,
        req.params.id,
        true
    );

    res.json({
        message: "Rute berhasil diperbarui",
        data: route
    });
}));


// =====================================
// DELETE - NONAKTIFKAN RUTE
// =====================================

router.delete("/:id", handle(async (req, res) => {

    // Melindungi rute bawaan yang masih
    // digunakan oleh jadwal demo frontend.

    if (
        ["K1-P", "K1-K"].includes(
            req.params.id.toUpperCase()
        )
    ) {
        throw fail(
            409,
            "Rute bawaan masih digunakan oleh jadwal demo."
        );
    }

    const [result] = await db.execute(`
        UPDATE rute
        SET active = FALSE
        WHERE id = ?
        AND active = TRUE
    `, [req.params.id]);

    if (!result.affectedRows) {
        throw fail(404, "Rute tidak ditemukan.");
    }

    res.json({
        message: "Rute berhasil dinonaktifkan"
    });
}));


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {

    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            message: "Kode rute sudah digunakan, termasuk rute nonaktif."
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