const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);


// =====================================
// MENGAMBIL DETAIL MASUKAN
// =====================================

async function findFeedback(id) {
    const [rows] = await db.execute(`
        SELECT
            m.id,
            m.user_id,
            u.name AS sender_name,
            u.email AS sender_email,
            m.category,
            m.subject,
            m.message,
            m.status,
            m.response,
            m.responded_by,
            a.name AS admin_name,
            m.responded_at,
            m.created_at,
            m.updated_at

        FROM masukan m

        JOIN users u
            ON u.id = m.user_id

        LEFT JOIN users a
            ON a.id = m.responded_by

        WHERE m.id = ?
        AND m.active = TRUE
    `, [id]);

    return rows[0] || null;
}


// =====================================
// READ - DAFTAR MASUKAN
// =====================================

router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT
            m.id,
            m.user_id,
            u.name AS sender_name,
            u.email AS sender_email,
            m.category,
            m.subject,
            m.message,
            m.status,
            m.response,
            m.responded_by,
            a.name AS admin_name,
            m.responded_at,
            m.created_at,
            m.updated_at

        FROM masukan m

        JOIN users u
            ON u.id = m.user_id

        LEFT JOIN users a
            ON a.id = m.responded_by

        WHERE m.active = TRUE

        ORDER BY
            FIELD(
                m.status,
                'Baru',
                'Diproses',
                'Ditanggapi'
            ),
            m.created_at DESC
    `);

    res.json({
        data: rows
    });
}));


// =====================================
// READ - DETAIL MASUKAN
// =====================================

router.get("/:id", handle(async (req, res) => {
    const feedback = await findFeedback(
        req.params.id
    );

    if (!feedback) {
        return res.status(404).json({
            message: "Masukan tidak ditemukan."
        });
    }

    res.json({
        data: feedback
    });
}));


// =====================================
// UPDATE - MEMPROSES MASUKAN
// =====================================

router.put("/:id/status", handle(async (req, res) => {
    const status = req.body?.status;

    if (!["Baru", "Diproses"].includes(status)) {
        return res.status(400).json({
            message: "Status masukan tidak valid."
        });
    }

    const [result] = await db.execute(`
        UPDATE masukan
        SET status = ?
        WHERE id = ?
        AND active = TRUE
        AND status != 'Ditanggapi'
    `, [status, req.params.id]);

    if (!result.affectedRows) {
        const feedback = await findFeedback(
            req.params.id
        );

        if (!feedback) {
            return res.status(404).json({
                message: "Masukan tidak ditemukan."
            });
        }

        if (feedback.status === "Ditanggapi") {
            return res.status(409).json({
                message: "Masukan sudah ditanggapi."
            });
        }
    }

    res.json({
        message: "Status masukan berhasil diperbarui.",
        data: await findFeedback(req.params.id)
    });
}));


// =====================================
// UPDATE - MEMBERIKAN TANGGAPAN
// =====================================

router.put("/:id/tanggapan", handle(async (req, res) => {
    const response = typeof req.body?.response === "string"
        ? req.body.response.trim()
        : "";

    if (!response || response.length > 5000) {
        return res.status(400).json({
            message:
                "Tanggapan wajib diisi, maksimal 5000 karakter."
        });
    }

    const [result] = await db.execute(`
        UPDATE masukan

        SET
            response = ?,
            responded_by = ?,
            responded_at = NOW(),
            status = 'Ditanggapi'

        WHERE id = ?
        AND active = TRUE
        AND status != 'Ditanggapi'
    `, [
        response,
        req.user.id,
        req.params.id
    ]);

    if (!result.affectedRows) {
        const feedback = await findFeedback(
            req.params.id
        );

        if (!feedback) {
            return res.status(404).json({
                message: "Masukan tidak ditemukan."
            });
        }

        return res.status(409).json({
            message: "Masukan sudah ditanggapi sebelumnya."
        });
    }

    res.json({
        message: "Tanggapan berhasil disimpan.",
        data: await findFeedback(req.params.id)
    });
}));

module.exports = router;