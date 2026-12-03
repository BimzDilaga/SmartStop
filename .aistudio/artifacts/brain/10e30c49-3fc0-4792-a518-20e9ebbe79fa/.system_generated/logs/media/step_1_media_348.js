const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");

const {
    requireAuth,
    requireRole
} = require("../middleware/authMiddleware");

const router = express.Router();

// Hanya admin yang boleh mengakses API ini
router.use(requireAuth);
router.use(requireRole("admin"));

// Perlindungan permintaan dari origin lain
router.use((req, res, next) => {
    const origin = req.get("Origin");

    if (
        req.method !== "GET" &&
        origin &&
        origin !== process.env.FRONTEND_ORIGIN
    ) {
        return res.status(403).json({
            message: "Origin tidak diizinkan"
        });
    }

    next();
});

const asyncHandler = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

// =====================================
// READ - MENAMPILKAN DAFTAR AKUN
// =====================================

router.get("/akun", asyncHandler(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT id, name, email, phone,
               role, category, status, created_at
        FROM users
        WHERE role IN ('penumpang', 'sopir')
        ORDER BY created_at DESC
    `);

    res.json({
        data: rows
    });
}));

// =====================================
// CREATE - MEMBUAT AKUN SOPIR
// =====================================

router.post("/akun", asyncHandler(async (req, res) => {
    const {
        name,
        email,
        phone,
        password,
        role
    } = req.body || {};

    if (role && role !== "sopir") {
        return res.status(400).json({
            message: "Hanya akun sopir yang dapat dibuat"
        });
    }

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100 ||
        typeof email !== "string" ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string" ||
        password.length < 8 ||
        Buffer.byteLength(password, "utf8") > 72 ||
        (phone && !/^[+0-9\s-]{8,20}$/.test(phone))
    ) {
        return res.status(400).json({
            message: "Data sopir tidak valid"
        });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);

    const [result] = await db.execute(`
        INSERT INTO users
        (
            name,
            email,
            phone,
            password_hash,
            role,
            category,
            status,
            created_by
        )
        VALUES (?, ?, ?, ?,
                'sopir', 'umum', 'aktif', ?)
    `, [
        name.trim(),
        normalizedEmail,
        phone || null,
        passwordHash,
        req.user.id
    ]);

    res.status(201).json({
        message: "Akun sopir berhasil dibuat",
        data: {
            id: result.insertId,
            name: name.trim(),
            email: normalizedEmail,
            phone: phone || null,
            role: "sopir",
            category: "umum",
            status: "aktif"
        }
    });
}));

// =====================================
// UPDATE - MENGEDIT INFORMASI AKUN
// =====================================

router.put("/akun/:id", asyncHandler(async (req, res) => {
    const id = req.params.id;
    const { name, phone } = req.body || {};

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100 ||
        (phone && !/^[+0-9\s-]{8,20}$/.test(phone))
    ) {
        return res.status(400).json({
            message: "Data akun tidak valid"
        });
    }

    const [result] = await db.execute(`
        UPDATE users
        SET name = ?, phone = ?
        WHERE id = ?
        AND role IN ('penumpang', 'sopir')
    `, [
        name.trim(),
        phone || null,
        id
    ]);

    if (!result.affectedRows) {
        return res.status(404).json({
            message: "Akun tidak ditemukan"
        });
    }

    const [rows] = await db.execute(`
        SELECT id, name, email, phone,
               role, category, status, created_at
        FROM users
        WHERE id = ?
    `, [id]);

    res.json({
        message: "Data akun berhasil diperbarui",
        data: rows[0]
    });
}));

// =====================================
// DELETE - MENONAKTIFKAN AKUN
// =====================================

router.delete("/akun/:id", asyncHandler(async (req, res) => {
    const id = req.params.id;
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        const [result] = await conn.execute(`
            UPDATE users
            SET status = 'nonaktif'
            WHERE id = ?
            AND role IN ('penumpang', 'sopir')
        `, [id]);

        if (!result.affectedRows) {
            await conn.rollback();

            return res.status(404).json({
                message: "Akun tidak ditemukan"
            });
        }

        // Mengakhiri sesi login akun tersebut
        await conn.execute(`
            DELETE FROM auth_sessions
            WHERE user_id = ?
        `, [id]);

        await conn.commit();

        res.json({
            message: "Akun berhasil dinonaktifkan"
        });

    } catch (error) {
        await conn.rollback();
        throw error;

    } finally {
        conn.release();
    }
}));

router.use("/halte", require("./stopRoutes"));
router.use("/rute", require("./routeRoutes"));
router.use("/kendaraan", require("./vehicleRoutes"));
router.use("/jadwal", require("./scheduleRoutes"));
router.use("/tarif", require("./fareRoutes"));
router.use("/informasi", require("./informationRoutes"));
router.use("/masukan", require("./feedbackRoutes"));
router.use("/dashboard", require("./dashboardRoutes"));
router.use("/verifikasi", require("./verificationRoutes"));

// =====================================
// PENANGANAN ERROR
// =====================================

router.use((error, req, res, next) => {
    console.error(error.message);
    if (err.code === "ER_SIGNAL_EXCEPTION") {
    return res.status(409).json({
        message: err.sqlMessage || err.message
    });
}

    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            message: "Email sudah digunakan"
        });
    }


    res.status(500).json({
        message: "Terjadi kesalahan pada server"
    });
});

module.exports = router;