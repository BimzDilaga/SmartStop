const express = require("express");
const db = require("../db");

const router = express.Router();

const handle = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const fail = (status, message) =>
    Object.assign(new Error(message), { status });


// =====================================
// QUERY DATA VERIFIKASI
// =====================================

const selectVerification = `
    SELECT
        v.id,
        v.user_id,
        u.name AS user_name,
        u.email AS user_email,
        u.category AS current_category,
        v.category,
        v.institution,
        v.student_number,
        v.document_name,
        v.document_mime,
        v.document_size,
        v.status,
        v.admin_note,
        v.reviewed_by,
        a.name AS reviewer_name,
        v.reviewed_at,
        v.revoked_by,
        v.revoked_at,
        v.revoke_reason,
        v.created_at,
        v.updated_at

    FROM verifikasi_pendidikan v

    JOIN users u
        ON u.id = v.user_id

    LEFT JOIN users a
        ON a.id = v.reviewed_by
`;

async function findVerification(id, connection = db) {
    const [rows] = await connection.execute(
        selectVerification + " WHERE v.id = ?",
        [id]
    );

    return rows[0] || null;
}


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

async function lockVerification(connection, id) {
    const [references] = await connection.execute(`
        SELECT user_id
        FROM verifikasi_pendidikan
        WHERE id = ?
    `, [id]);

    if (!references.length) {
        throw fail(
            404,
            "Pengajuan verifikasi tidak ditemukan."
        );
    }

    const [users] = await connection.execute(`
        SELECT id, role, status, category
        FROM users
        WHERE id = ?
        FOR UPDATE
    `, [references[0].user_id]);

    const user = users[0];

    if (!user || user.role !== "penumpang") {
        throw fail(
            409,
            "Akun penumpang tidak valid."
        );
    }

    const [rows] = await connection.execute(`
        SELECT id, user_id, category, status
        FROM verifikasi_pendidikan
        WHERE id = ?
        FOR UPDATE
    `, [id]);

    if (!rows.length) {
        throw fail(
            404,
            "Pengajuan verifikasi tidak ditemukan."
        );
    }

    return {
        user,
        verification: rows[0]
    };
}


// =====================================
// READ - DAFTAR VERIFIKASI
// =====================================

router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(
        selectVerification + `
            ORDER BY
                FIELD(
                    v.status,
                    'Menunggu',
                    'Disetujui',
                    'Ditolak',
                    'Dicabut'
                ),
                v.created_at DESC,
                v.id DESC
        `
    );

    res.set("Cache-Control", "no-store");

    res.json({
        data: rows
    });
}));


// =====================================
// READ - DETAIL VERIFIKASI
// =====================================

router.get("/:id", handle(async (req, res) => {
    const verification = await findVerification(
        req.params.id
    );

    if (!verification) {
        throw fail(
            404,
            "Pengajuan verifikasi tidak ditemukan."
        );
    }

    res.set("Cache-Control", "no-store");

    res.json({
        data: verification
    });
}));


// =====================================
// DOWNLOAD DOKUMEN VERIFIKASI
// =====================================

router.get("/:id/dokumen", handle(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT
            document_name,
            document_mime,
            document_data

        FROM verifikasi_pendidikan

        WHERE id = ?
    `, [req.params.id]);

    if (!rows.length) {
        throw fail(
            404,
            "Dokumen tidak ditemukan."
        );
    }

    const document = rows[0];

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "application/pdf"
    ];

    if (!allowedTypes.includes(document.document_mime)) {
        throw fail(
            415,
            "Jenis dokumen tidak didukung."
        );
    }

    const extension = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "application/pdf": ".pdf"
    }[document.document_mime];

    const safeName =
        "verifikasi-" +
        Number(req.params.id) +
        extension;

    res.set({
        "Content-Type": document.document_mime,
        "Content-Disposition":
            `attachment; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
    });

    res.send(document.document_data);
}));


// =====================================
// UPDATE - SETUJUI ATAU TOLAK
// =====================================

router.put("/:id/review", handle(async (req, res) => {
    const id = req.params.id;

    const status = req.body?.status;

    const note =
        typeof req.body?.admin_note === "string"
            ? req.body.admin_note.trim()
            : "";

    if (!["Disetujui", "Ditolak"].includes(status)) {
        throw fail(
            400,
            "Status pemeriksaan tidak valid."
        );
    }

    if (status === "Ditolak" && !note) {
        throw fail(
            400,
            "Alasan penolakan wajib diisi."
        );
    }

    if (note.length > 1000) {
        throw fail(
            400,
            "Catatan maksimal 1000 karakter."
        );
    }

    const stored = await transaction(
        async connection => {

            const { user, verification } =
                await lockVerification(
                    connection,
                    id
                );

            if (verification.status !== "Menunggu") {
                throw fail(
                    409,
                    "Pengajuan sudah diperiksa sebelumnya."
                );
            }

            if (status === "Disetujui") {

                if (user.status !== "aktif") {
                    throw fail(
                        409,
                        "Akun penumpang belum aktif."
                    );
                }

                if (user.category !== "umum") {
                    throw fail(
                        409,
                        "Penumpang sudah memiliki kategori pendidikan."
                    );
                }

                const [approved] =
                    await connection.execute(`
                        SELECT id
                        FROM verifikasi_pendidikan
                        WHERE user_id = ?
                        AND status = 'Disetujui'
                        LIMIT 1
                        FOR UPDATE
                    `, [user.id]);

                if (approved.length) {
                    throw fail(
                        409,
                        "Penumpang sudah memiliki verifikasi aktif."
                    );
                }

                await connection.execute(`
                    UPDATE users
                    SET category = ?
                    WHERE id = ?
                `, [
                    verification.category,
                    user.id
                ]);
            }

            await connection.execute(`
                UPDATE verifikasi_pendidikan

                SET
                    status = ?,
                    admin_note = ?,
                    reviewed_by = ?,
                    reviewed_at = NOW()

                WHERE id = ?
            `, [
                status,
                note || null,
                req.user.id,
                id
            ]);

            return findVerification(id, connection);
        }
    );

    res.json({
        message:
            status === "Disetujui"
                ? "Verifikasi berhasil disetujui."
                : "Pengajuan verifikasi ditolak.",

        data: stored
    });
}));


// =====================================
// UPDATE - CABUT VERIFIKASI
// =====================================

router.put("/:id/revoke", handle(async (req, res) => {
    const id = req.params.id;

    const reason =
        typeof req.body?.revoke_reason === "string"
            ? req.body.revoke_reason.trim()
            : "";

    if (!reason || reason.length > 1000) {
        throw fail(
            400,
            "Alasan pencabutan wajib diisi, maksimal 1000 karakter."
        );
    }

    const stored = await transaction(
        async connection => {

            const { user, verification } =
                await lockVerification(
                    connection,
                    id
                );

            if (verification.status !== "Disetujui") {
                throw fail(
                    409,
                    "Hanya verifikasi aktif yang dapat dicabut."
                );
            }

            await connection.execute(`
                UPDATE verifikasi_pendidikan

                SET
                    status = 'Dicabut',
                    revoked_by = ?,
                    revoked_at = NOW(),
                    revoke_reason = ?

                WHERE id = ?
            `, [
                req.user.id,
                reason,
                id
            ]);

            await connection.execute(`
                UPDATE users
                SET category = 'umum'
                WHERE id = ?
            `, [user.id]);

            return findVerification(id, connection);
        }
    );

    res.json({
        message: "Verifikasi berhasil dicabut.",
        data: stored
    });
}));


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {
    if (err.status) {
        return res.status(err.status).json({
            message: err.message
        });
    }

    next(err);
});

module.exports = router;