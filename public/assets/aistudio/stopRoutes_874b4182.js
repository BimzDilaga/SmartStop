const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

// Mengubah format data MySQL ke format frontend
function formatStop(row) {
    return {
        ...row,
        address: row.address || "",
        lat: row.lat === null ? "" : Number(row.lat),
        lng: row.lng === null ? "" : Number(row.lng),
        verified: Boolean(row.verified)
    };
}

// Validasi input halte
function validate(body) {
    const { name, type, area, address, lat, lng } = body;

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100
    ) return null;

    if (!["Terminal bus", "Halte portabel"].includes(type))
        return null;

    if (!["Banyumas", "Purbalingga"].includes(area))
        return null;

    if (
        address != null &&
        (typeof address !== "string" || address.length > 500)
    ) return null;

    const noLat = lat === "" || lat == null;
    const noLng = lng === "" || lng == null;

    if (noLat !== noLng) return null;

    const latitude = noLat ? null : Number(lat);
    const longitude = noLng ? null : Number(lng);

    if (
        !noLat &&
        (!Number.isFinite(latitude) ||
         !Number.isFinite(longitude) ||
         latitude < -90 || latitude > 90 ||
         longitude < -180 || longitude > 180)
    ) return null;

    return [
        name.trim(),
        type,
        area,
        address || "",
        latitude,
        longitude
    ];
}

async function findStop(id) {
    const [rows] = await db.execute(
        `SELECT id, name, type, area, address,
                lat, lng, verified
         FROM halte
         WHERE id = ? AND active = TRUE`,
        [id]
    );

    return rows.length ? formatStop(rows[0]) : null;
}

// READ - Menampilkan daftar halte
router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT id, name, type, area, address,
               lat, lng, verified
        FROM halte
        WHERE active = TRUE
        ORDER BY id
    `);

    res.json({
        data: rows.map(formatStop)
    });
}));

// READ - Detail halte
router.get("/:id", handle(async (req, res) => {
    const stop = await findStop(req.params.id);

    if (!stop) {
        return res.status(404).json({
            message: "Halte tidak ditemukan"
        });
    }

    res.json({ data: stop });
}));

// CREATE - Menambah halte
router.post("/", handle(async (req, res) => {
    const body = req.body || {};
    const values = validate(body);

    if (
        !values ||
        typeof body.id !== "string" ||
        !/^HLT-[A-Z0-9]{8}$/.test(body.id)
    ) {
        return res.status(400).json({
            message: "Data halte tidak valid"
        });
    }

    await db.execute(`
        INSERT INTO halte
        (id, name, type, area, address,
         lat, lng, verified, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, FALSE, TRUE)
    `, [body.id, ...values]);

    res.status(201).json({
        message: "Halte berhasil ditambahkan",
        data: await findStop(body.id)
    });
}));

// UPDATE - Memperbarui halte
router.put("/:id", handle(async (req, res) => {
    const values = validate(req.body || {});

    if (!values) {
        return res.status(400).json({
            message: "Data halte tidak valid"
        });
    }

    const [result] = await db.execute(`
        UPDATE halte
        SET name = ?, type = ?, area = ?,
            address = ?, lat = ?, lng = ?,
            verified = FALSE
        WHERE id = ? AND active = TRUE
    `, [...values, req.params.id]);

    if (!result.affectedRows) {
        return res.status(404).json({
            message: "Halte tidak ditemukan"
        });
    }

    res.json({
        message: "Halte berhasil diperbarui",
        data: await findStop(req.params.id)
    });
}));

// DELETE - Menonaktifkan halte
router.delete("/:id", handle(async (req, res) => {
    const id = req.params.id;
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        const [stops] = await conn.execute(`
            SELECT id
            FROM halte
            WHERE id = ?
            AND active = TRUE
            FOR UPDATE
        `, [id]);

        if (!stops.length) {
            await conn.rollback();

            return res.status(404).json({
                message: "Halte tidak ditemukan"
            });
        }

        const [routes] = await conn.execute(`
            SELECT r.id, r.name
            FROM rute_halte rh
            JOIN rute r ON r.id = rh.route_id
            WHERE rh.stop_id = ?
            AND r.active = TRUE
        `, [id]);

        if (routes.length > 0) {
            await conn.rollback();

            return res.status(409).json({
                message:
                    "Halte masih digunakan oleh rute: " +
                    routes.map(r => r.name).join(", ")
            });
        }

        await conn.execute(`
            UPDATE halte
            SET active = FALSE
            WHERE id = ?
        `, [id]);

        await conn.commit();

        res.json({
            message: "Halte berhasil dinonaktifkan"
        });

    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
}));

module.exports = router;