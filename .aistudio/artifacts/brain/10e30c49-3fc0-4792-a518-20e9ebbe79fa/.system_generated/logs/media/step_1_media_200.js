const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);


// =====================================
// VALIDASI DATA KENDARAAN
// =====================================

function validate(body) {
    const name = String(body.name || "").trim();

    const plateNumber = String(body.plate_number || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");

    const capacity = Number(body.capacity);

    const status = body.status || "Tersedia";

    if (!name || name.length > 100) {
        throw Object.assign(
            new Error("Nama kendaraan tidak valid."),
            { status: 400 }
        );
    }

    if (!plateNumber || plateNumber.length > 20) {
        throw Object.assign(
            new Error("Nomor polisi tidak valid."),
            { status: 400 }
        );
    }

    if (
        !Number.isInteger(capacity) ||
        capacity < 1 ||
        capacity > 200
    ) {
        throw Object.assign(
            new Error("Kapasitas harus antara 1 sampai 200."),
            { status: 400 }
        );
    }

    if (![
        "Tersedia",
        "Beroperasi",
        "Perawatan"
    ].includes(status)) {
        throw Object.assign(
            new Error("Status kendaraan tidak valid."),
            { status: 400 }
        );
    }

    return [name, plateNumber, capacity, status];
}


// =====================================
// MENGAMBIL DETAIL KENDARAAN
// =====================================

async function findVehicle(id) {
    const [rows] = await db.execute(`
        SELECT
            id,
            name,
            plate_number,
            capacity,
            status,
            active
        FROM kendaraan
        WHERE id = ?
        AND active = TRUE
    `, [id]);

    return rows[0] || null;
}


// =====================================
// READ - DAFTAR KENDARAAN
// =====================================

router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT
            id,
            name,
            plate_number,
            capacity,
            status,
            active
        FROM kendaraan
        WHERE active = TRUE
        ORDER BY id
    `);

    res.json({
        data: rows
    });
}));


// =====================================
// READ - DETAIL KENDARAAN
// =====================================

router.get("/:id", handle(async (req, res) => {
    const vehicle = await findVehicle(req.params.id);

    if (!vehicle) {
        return res.status(404).json({
            message: "Kendaraan tidak ditemukan."
        });
    }

    res.json({
        data: vehicle
    });
}));


// =====================================
// CREATE - TAMBAH KENDARAAN
// =====================================

router.post("/", handle(async (req, res) => {
    const body = req.body || {};

    const id = String(body.id || "")
        .trim()
        .toUpperCase();

    if (!/^[A-Z0-9][A-Z0-9-]{0,23}$/.test(id)) {
        return res.status(400).json({
            message: "Kode kendaraan tidak valid."
        });
    }

    const values = validate(body);

    await db.execute(`
        INSERT INTO kendaraan (
            id,
            name,
            plate_number,
            capacity,
            status,
            active
        )
        VALUES (?, ?, ?, ?, ?, TRUE)
    `, [id, ...values]);

    res.status(201).json({
        message: "Kendaraan berhasil ditambahkan.",
        data: await findVehicle(id)
    });
}));


// =====================================
// UPDATE - EDIT KENDARAAN
// =====================================

router.put("/:id", handle(async (req, res) => {
    const body = req.body || {};
    const values = validate(body);

    const [result] = await db.execute(`
        UPDATE kendaraan
        SET
            name = ?,
            plate_number = ?,
            capacity = ?,
            status = ?
        WHERE id = ?
        AND active = TRUE
    `, [...values, req.params.id]);

    if (!result.affectedRows) {
        return res.status(404).json({
            message: "Kendaraan tidak ditemukan."
        });
    }

    res.json({
        message: "Kendaraan berhasil diperbarui.",
        data: await findVehicle(req.params.id)
    });
}));


// =====================================
// DELETE - NONAKTIFKAN KENDARAAN
// =====================================

router.delete("/:id", handle(async (req, res) => {
    const [result] = await db.execute(`
        UPDATE kendaraan
        SET active = FALSE
        WHERE id = ?
        AND active = TRUE
        AND status != 'Beroperasi'
    `, [req.params.id]);

    if (!result.affectedRows) {
        const vehicle = await findVehicle(req.params.id);

        if (!vehicle) {
            return res.status(404).json({
                message: "Kendaraan tidak ditemukan."
            });
        }

        return res.status(409).json({
            message:
                "Kendaraan sedang beroperasi dan tidak dapat dinonaktifkan."
        });
    }

    res.json({
        message: "Kendaraan berhasil dinonaktifkan."
    });
}));


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {
    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            message:
                "Kode kendaraan atau nomor polisi sudah digunakan."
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