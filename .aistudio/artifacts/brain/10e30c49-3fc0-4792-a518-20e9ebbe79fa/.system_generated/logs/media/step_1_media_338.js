const express = require("express");
const multer = require("multer");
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

const fail = (status, message) =>
    Object.assign(new Error(message), { status });


// =====================================
// KONFIGURASI UPLOAD
// =====================================

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 3,
        fieldSize: 1024,
        parts: 5
    },

    fileFilter(req, file, callback) {
        const allowed = [
            "image/jpeg",
            "image/png",
            "application/pdf"
        ];

        if (!allowed.includes(file.mimetype)) {
            return callback(
                fail(
                    415,
                    "Dokumen harus berformat JPG, PNG, atau PDF."
                )
            );
        }

        callback(null, true);
    }
});


// =====================================
// VALIDASI ISI FILE
// =====================================

function validDocument(file) {
    if (!file || !file.buffer) {
        return false;
    }

    const buffer = file.buffer;

    if (file.mimetype === "image/jpeg") {
        return buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff;
    }

    if (file.mimetype === "image/png") {
        return buffer.length >= 8 &&
            buffer.subarray(0, 8).equals(
                Buffer.from([
                    137, 80, 78, 71,
                    13, 10, 26, 10
                ])
            );
    }

    if (file.mimetype === "application/pdf") {
        return buffer
            .subarray(0, 5)
            .toString() === "%PDF-";
    }

    return false;
}


// =====================================
// QUERY RIWAYAT VERIFIKASI
// =====================================

const selectVerification = `
    SELECT
        id,
        user_id,
        category,
        institution,
        student_number,
        document_name,
        document_mime,
        document_size,
        status,
        admin_note,
        reviewed_at,
        revoked_at,
        revoke_reason,
        created_at,
        updated_at

    FROM verifikasi_pendidikan
`;


// =====================================
// READ - RIWAYAT PENGAJUAN SENDIRI
// =====================================

router.get("/", handle(async (req, res) => {
    const [rows] = await db.execute(
        selectVerification + `
            WHERE user_id = ?
            ORDER BY id DESC
        `,
        [req.user.id]
    );

    res.json({
        data: rows
    });
}));


// =====================================
// CREATE - PENGAJUAN VERIFIKASI
// =====================================

router.post(
    "/",
    upload.single("document"),

    handle(async (req, res) => {

        const category = req.body?.category;

        const institution = String(
            req.body?.institution || ""
        ).trim();

        const studentNumber = String(
            req.body?.student_number || ""
        ).trim();

        if (!["pelajar", "mahasiswa"].includes(category)) {
            throw fail(
                400,
                "Kategori pendidikan tidak valid."
            );
        }

        if (!institution || institution.length > 150) {
            throw fail(
                400,
                "Nama sekolah atau universitas tidak valid."
            );
        }

        if (
            !studentNumber ||
            studentNumber.length > 50
        ) {
            throw fail(
                400,
                "NIS atau NIM tidak valid."
            );
        }

        if (!req.file) {
            throw fail(
                400,
                "Dokumen identitas wajib diunggah."
            );
        }

        if (!validDocument(req.file)) {
            throw fail(
                415,
                "Isi file tidak sesuai format dokumen."
            );
        }

        const connection = await db.getConnection();

        let stored;

        try {
            await connection.beginTransaction();

            // Mengunci akun untuk mencegah
            // pengajuan ganda secara bersamaan.

            const [users] = await connection.execute(`
                SELECT
                    id,
                    category,
                    role,
                    status

                FROM users

                WHERE id = ?

                FOR UPDATE
            `, [req.user.id]);

            const user = users[0];

            if (
                !user ||
                user.role !== "penumpang" ||
                user.status !== "aktif"
            ) {
                throw fail(
                    403,
                    "Akun penumpang tidak aktif."
                );
            }

            if (user.category !== "umum") {
                throw fail(
                    409,
                    "Akun sudah memiliki kategori pendidikan."
                );
            }

            const [existing] = await connection.execute(`
                SELECT id, status

                FROM verifikasi_pendidikan

                WHERE user_id = ?

                AND status IN (
                    'Menunggu',
                    'Disetujui'
                )

                LIMIT 1

                FOR UPDATE
            `, [user.id]);

            if (existing.length) {
                throw fail(
                    409,
                    "Masih terdapat pengajuan atau verifikasi aktif."
                );
            }

            const [result] = await connection.execute(`
                INSERT INTO verifikasi_pendidikan (
                    user_id,
                    category,
                    institution,
                    student_number,
                    document_name,
                    document_mime,
                    document_size,
                    document_data,
                    status
                )

                VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?,
                    'Menunggu'
                )
            `, [
                user.id,
                category,
                institution,
                studentNumber,
                req.file.originalname.slice(0, 255),
                req.file.mimetype,
                req.file.size,
                req.file.buffer
            ]);

            const [rows] = await connection.execute(
                selectVerification + " WHERE id = ?",
                [result.insertId]
            );

            stored = rows[0];

            await connection.commit();

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }

        res.status(201).json({
            message:
                "Pengajuan berhasil dikirim. Silakan tunggu pemeriksaan admin.",

            data: stored
        });
    })
);


// =====================================
// PENANGANAN ERROR
// =====================================

router.use((err, req, res, next) => {

    if (err instanceof multer.MulterError) {

        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                message: "Ukuran dokumen maksimal 5 MB."
            });
        }

        return res.status(400).json({
            message: "Format pengiriman dokumen tidak valid."
        });
    }

    if (err.status) {
        return res.status(err.status).json({
            message: err.message
        });
    }

    console.error("Verification upload error:", err);

    res.status(500).json({
        message: "Terjadi kesalahan pada server."
    });
});

module.exports = router;