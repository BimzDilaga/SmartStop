const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const categories = [
    "umum",
    "pelajar",
    "mahasiswa"
];

// =====================================
// READ - DAFTAR TARIF
// =====================================

router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT
            id,
            category,
            nominal,
            updated_at
        FROM tarif
        ORDER BY FIELD(
            category,
            'umum',
            'pelajar',
            'mahasiswa'
        )
    `);

    res.json({
        data: rows
    });
}));

// =====================================
// READ - DETAIL TARIF
// =====================================

router.get("/:category", handle(async (req, res) => {
    const category = req.params.category;

    if (!categories.includes(category)) {
        return res.status(400).json({
            message: "Kategori tarif tidak valid."
        });
    }

    const [rows] = await db.execute(`
        SELECT id, category, nominal, updated_at
        FROM tarif
        WHERE category = ?
    `, [category]);

    if (!rows.length) {
        return res.status(404).json({
            message: "Tarif tidak ditemukan."
        });
    }

    res.json({
        data: rows[0]
    });
}));

// =====================================
// UPDATE - UBAH TARIF
// =====================================

router.put("/:category", handle(async (req, res) => {
    const category = req.params.category;
    const nominal = req.body?.nominal;

    if (!categories.includes(category)) {
        return res.status(400).json({
            message: "Kategori tarif tidak valid."
        });
    }

    if (
        !Number.isInteger(nominal) ||
        nominal < 0 ||
        nominal > 1000000
    ) {
        return res.status(400).json({
            message: "Nominal tarif tidak valid."
        });
    }

    const [result] = await db.execute(`
        UPDATE tarif
        SET nominal = ?
        WHERE category = ?
    `, [nominal, category]);

    if (!result.affectedRows) {
        const [existing] = await db.execute(`
            SELECT id
            FROM tarif
            WHERE category = ?
        `, [category]);

        if (!existing.length) {
            return res.status(404).json({
                message: "Tarif tidak ditemukan."
            });
        }
    }

    const [rows] = await db.execute(`
        SELECT
            id,
            category,
            nominal,
            updated_at
        FROM tarif
        WHERE category = ?
    `, [category]);

    res.json({
        message: "Tarif berhasil diperbarui.",
        data: rows[0]
    });
}));

module.exports = router;