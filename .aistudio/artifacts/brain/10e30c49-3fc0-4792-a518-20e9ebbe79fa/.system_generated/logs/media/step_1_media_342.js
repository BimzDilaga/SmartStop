const express = require("express");
const db = require("../db");

const {
    requireAuth,
    requireRole
} = require("../middleware/authMiddleware");

const router = express.Router();

router.use(requireAuth);
router.use(requireRole("penumpang"));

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


// =====================================
// READ - DAFTAR NOTIFIKASI PENUMPANG
// =====================================

router.get("/", handle(async (req, res) => {

    const page = Number(req.query.page || 1);

    if (
        !Number.isInteger(page) ||
        page < 1 ||
        page > 1000000
    ) {
        return res.status(400).json({
            message: "Halaman tidak valid."
        });
    }

    const limit = 50;
    const offset = (page - 1) * limit;

    const [rows] = await db.execute(`
        SELECT
            id,
            type,
            title,
            message,
            reference_id,
            is_read,
            read_at,
            created_at

        FROM notifikasi

        WHERE user_id = ?

        ORDER BY created_at DESC, id DESC

        LIMIT ? OFFSET ?
    `, [
        req.user.id,
        limit,
        offset
    ]);

    const [counts] = await db.execute(`
        SELECT
            COUNT(*) AS total,
            COUNT(
                CASE WHEN is_read = FALSE
                THEN 1 END
            ) AS unread_count

        FROM notifikasi

        WHERE user_id = ?
    `, [req.user.id]);

    res.json({
        data: rows.map(item => ({
            ...item,
            is_read: Boolean(item.is_read)
        })),

        total: Number(counts[0].total),

        unread_count:
            Number(counts[0].unread_count),

        page,
        page_size: limit
    });
}));


// =====================================
// READ - JUMLAH NOTIFIKASI BELUM DIBACA
// =====================================

router.get("/unread-count", handle(async (req, res) => {

    const [rows] = await db.execute(`
        SELECT COUNT(*) AS total

        FROM notifikasi

        WHERE user_id = ?
        AND is_read = FALSE
    `, [req.user.id]);

    res.json({
        unread_count: Number(rows[0].total)
    });
}));


// =====================================
// UPDATE - TANDAI SEMUA SUDAH DIBACA
// =====================================

router.put("/dibaca-semua", handle(async (req, res) => {

    const [result] = await db.execute(`
        UPDATE notifikasi

        SET
            is_read = TRUE,
            read_at = NOW()

        WHERE user_id = ?
        AND is_read = FALSE
    `, [req.user.id]);

    res.json({
        message:
            "Seluruh notifikasi telah ditandai dibaca.",

        updated: result.affectedRows
    });
}));


// =====================================
// UPDATE - TANDAI SATU NOTIFIKASI DIBACA
// =====================================

router.put("/:id/dibaca", handle(async (req, res) => {

    const id = Number(req.params.id);

    if (
        !Number.isInteger(id) ||
        id < 1 ||
        id > 4294967295
    ) {
        return res.status(400).json({
            message: "ID notifikasi tidak valid."
        });
    }

    const [result] = await db.execute(`
        UPDATE notifikasi

        SET
            read_at = COALESCE(read_at, NOW()),
            is_read = TRUE

        WHERE id = ?
        AND user_id = ?
    `, [
        id,
        req.user.id
    ]);

    if (!result.affectedRows) {

        const [rows] = await db.execute(`
            SELECT id
            FROM notifikasi
            WHERE id = ?
            AND user_id = ?
        `, [id, req.user.id]);

        if (!rows.length) {
            return res.status(404).json({
                message: "Notifikasi tidak ditemukan."
            });
        }
    }

    res.json({
        message: "Notifikasi telah dibaca."
    });
}));


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {

    console.error("Inbox error:", err);

    res.status(500).json({
        message: "Terjadi kesalahan pada server."
    });
});

module.exports = router;