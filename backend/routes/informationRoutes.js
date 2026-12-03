const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const fail = (status, message) =>
    Object.assign(new Error(message), { status });

const categories = [
    "Pengumuman",
    "Perubahan Jadwal",
    "Perubahan Rute",
    "Gangguan Layanan"
];


// =====================================
// VALIDASI INFORMASI
// =====================================

function validate(body) {
    const title = String(body.title || "").trim();
    const content = String(body.content || "").trim();

    const category = body.category || "Pengumuman";
    const status = body.status || "Draf";

    if (!title || title.length > 150) {
        throw fail(
            400,
            "Judul informasi wajib diisi, maksimal 150 karakter."
        );
    }

    if (!content || content.length > 10000) {
        throw fail(
            400,
            "Isi informasi wajib diisi, maksimal 10000 karakter."
        );
    }

    if (!categories.includes(category)) {
        throw fail(400, "Kategori informasi tidak valid.");
    }

    if (!["Draf", "Dipublikasikan"].includes(status)) {
        throw fail(400, "Status informasi tidak valid.");
    }

    return {
        title,
        content,
        category,
        status
    };
}


// =====================================
// AMBIL DETAIL INFORMASI
// =====================================

async function findInformation(id) {
    const [rows] = await db.execute(`
        SELECT
            i.id,
            i.title,
            i.category,
            i.content,
            i.status,
            i.created_by,
            u.name AS author,
            i.published_at,
            i.created_at,
            i.updated_at

        FROM informasi i

        JOIN users u
            ON u.id = i.created_by

        WHERE i.id = ?
        AND i.active = TRUE
    `, [id]);

    return rows[0] || null;
}


// =====================================
// READ - DAFTAR INFORMASI
// =====================================

router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT
            i.id,
            i.title,
            i.category,
            i.content,
            i.status,
            i.created_by,
            u.name AS author,
            i.published_at,
            i.created_at,
            i.updated_at

        FROM informasi i

        JOIN users u
            ON u.id = i.created_by

        WHERE i.active = TRUE

        ORDER BY i.created_at DESC
    `);

    res.json({
        data: rows
    });
}));


// =====================================
// READ - DETAIL INFORMASI
// =====================================

router.get("/:id", handle(async (req, res) => {
    const information = await findInformation(
        req.params.id
    );

    if (!information) {
        throw fail(
            404,
            "Informasi tidak ditemukan."
        );
    }

    res.json({
        data: information
    });
}));


// =====================================
// CREATE - TAMBAH INFORMASI
// =====================================

router.post("/", handle(async (req, res) => {
    const body = req.body || {};

    const id = String(body.id || "")
        .trim()
        .toUpperCase();

    if (!/^[A-Z0-9][A-Z0-9-]{0,23}$/.test(id)) {
        throw fail(
            400,
            "Kode informasi tidak valid."
        );
    }

    const info = validate(body);

    await db.execute(`
        INSERT INTO informasi (
            id,
            title,
            category,
            content,
            status,
            created_by,
            published_at,
            active
        )

        VALUES (
            ?, ?, ?, ?, ?, ?,
            IF(? = 'Dipublikasikan', NOW(), NULL),
            TRUE
        )
    `, [
        id,
        info.title,
        info.category,
        info.content,
        info.status,
        req.user.id,
        info.status
    ]);

    res.status(201).json({
        message: "Informasi berhasil ditambahkan.",
        data: await findInformation(id)
    });
}));


// =====================================
// UPDATE - UBAH INFORMASI
// =====================================

router.put("/:id", handle(async (req, res) => {
    const id = req.params.id;

    const info = validate(req.body || {});

    const [result] = await db.execute(`
        UPDATE informasi

        SET
            title = ?,
            category = ?,
            content = ?,

            published_at = CASE
                WHEN ? = 'Draf'
                    THEN NULL

                WHEN published_at IS NULL
                    THEN NOW()

                ELSE published_at
            END,

            status = ?

        WHERE id = ?
        AND active = TRUE

    `, [
        info.title,
        info.category,
        info.content,
        info.status,
        info.status,
        id
    ]);

    if (!result.affectedRows) {
        throw fail(
            404,
            "Informasi tidak ditemukan."
        );
    }

    res.json({
        message: "Informasi berhasil diperbarui.",
        data: await findInformation(id)
    });
}));


// =====================================
// DELETE - NONAKTIFKAN INFORMASI
// =====================================

router.delete("/:id", handle(async (req, res) => {
    const [result] = await db.execute(`
        UPDATE informasi
        SET active = FALSE
        WHERE id = ?
        AND active = TRUE
    `, [req.params.id]);

    if (!result.affectedRows) {
        throw fail(
            404,
            "Informasi tidak ditemukan."
        );
    }

    res.json({
        message: "Informasi berhasil dinonaktifkan."
    });
}));


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {
    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            message: "Kode informasi sudah digunakan."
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