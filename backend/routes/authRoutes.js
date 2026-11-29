const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { rateLimit } = require("express-rate-limit");

const db = require("../db");

const {
    createOTP,
    verifyOTP
} = require("../services/otpService");

const {
    requireAuth,
    hashToken
} = require("../middleware/authMiddleware");

const router = express.Router();

const cookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/"
};

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        message: "Terlalu banyak percobaan. Coba lagi nanti."
    }
});

router.use(authLimiter);

// Memeriksa origin untuk permintaan yang mengubah data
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

function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
}

function validPassword(password) {
    return typeof password === "string" &&
        password.length >= 8 &&
        Buffer.byteLength(password, "utf8") <= 72;
}

function publicUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        category: user.category,
        status: user.status
    };
}

// =====================================
// REGISTER PENUMPANG
// =====================================

router.post("/register", async (req, res) => {
    const { name, phone, password, category } = req.body || {};
    const email = normalizeEmail(req.body?.email);

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100 ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !validPassword(password)
    ) {
        return res.status(400).json({
            message: "Data tidak valid. Password minimal 8 karakter"
        });
    }

    if (phone && !/^[+0-9\s-]{8,20}$/.test(phone)) {
        return res.status(400).json({
            message: "Nomor telepon tidak valid"
        });
    }

    if (category && category !== "umum") {
        return res.status(400).json({
            message: "Registrasi pelajar belum diaktifkan"
        });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let result;

    try {
        [result] = await db.execute(
            `INSERT INTO users
             (name, email, phone, password_hash,
              role, category, status)
             VALUES (?, ?, ?, ?,
             'penumpang', 'umum', 'menunggu_verifikasi')`,
            [name.trim(), email, phone || null, passwordHash]
        );
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Email sudah terdaftar"
            });
        }

        throw error;
    }

    await createOTP(result.insertId, email, "register");

    res.status(201).json({
        message: "Registrasi berhasil. Silakan verifikasi OTP",
        data: {
            id: result.insertId,
            email,
            requiresVerification: true
        }
    });
});

// =====================================
// VERIFIKASI EMAIL
// =====================================

router.post("/verify-email", async (req, res) => {
    const body = req.body || {};

    // Mendukung kontrak frontend { token: "email:otp" }
    const parts = String(body.token || "").split(":");

    const email = normalizeEmail(body.email || parts[0]);
    const otp = String(body.otp || parts[1] || "");

    if (!/^\d{6}$/.test(otp)) {
        return res.status(400).json({
            message: "Kode OTP harus terdiri dari 6 digit"
        });
    }

    const [rows] = await db.execute(
        `SELECT id FROM users
         WHERE email = ?
         AND status = 'menunggu_verifikasi'`,
        [email]
    );

    if (!rows.length) {
        return res.status(400).json({
            message: "Pengajuan verifikasi tidak valid"
        });
    }

    const valid = await verifyOTP(
        rows[0].id,
        otp,
        "register",
        async conn => {
            const [result] = await conn.execute(
                `UPDATE users
                 SET status = 'aktif',
                     email_verified_at = NOW()
                 WHERE id = ?
                 AND status = 'menunggu_verifikasi'`,
                [rows[0].id]
            );

            if (!result.affectedRows) {
                throw new Error("Status akun sudah berubah");
            }
        }
    );

    if (!valid) {
        return res.status(400).json({
            message: "OTP salah, kedaluwarsa, atau sudah digunakan"
        });
    }

    res.json({
        message: "Email berhasil diverifikasi",
        data: { verified: true }
    });
});

// =====================================
// KIRIM ULANG OTP REGISTER
// =====================================

router.post("/resend-verification", async (req, res) => {
    const email = normalizeEmail(req.body?.email);

    const [rows] = await db.execute(
        `SELECT id FROM users
         WHERE email = ?
         AND status = 'menunggu_verifikasi'`,
        [email]
    );

    if (rows.length) {
        await createOTP(rows[0].id, email, "register");
    }

    res.json({
        message: "Jika memenuhi syarat, OTP baru akan dikirim"
    });
});

// =====================================
// LOGIN BERDASARKAN ROLE
// =====================================

function login(expectedRole) {
    return async (req, res) => {
        const email = normalizeEmail(req.body?.email);
        const password = req.body?.password;

        if (!email || !validPassword(password)) {
            return res.status(400).json({
                message: "Email atau password tidak valid"
            });
        }

        const [rows] = await db.execute(
            "SELECT * FROM users WHERE email = ? AND role = ?",
            [email, expectedRole]
        );

        const user = rows[0];

        if (
            !user ||
            !(await bcrypt.compare(password, user.password_hash))
        ) {
            return res.status(401).json({
                message: "Email atau password salah"
            });
        }

        if (user.status !== "aktif") {
            return res.status(403).json({
                message: "Akun belum aktif atau dinonaktifkan"
            });
        }

        const token = crypto.randomBytes(32).toString("hex");

        await db.execute(
            `INSERT INTO auth_sessions
             (user_id, token_hash, expires_at)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))`,
            [user.id, hashToken(token)]
        );

        res.cookie("smartstop_session", token, {
            ...cookieOptions,
            maxAge: 7 * 24 * 60 * 60 * 1000
        });

        res.json({
            message: "Login berhasil",
            data: publicUser(user)
        });
    };
}

router.post("/login", login("penumpang"));
router.post("/admin/login", login("admin"));
router.post("/driver/login", login("sopir"));

// =====================================
// DATA AKUN YANG SEDANG LOGIN
// =====================================

router.get("/me", requireAuth, (req, res) => {
    res.json({
        data: req.user
    });
});

// =====================================
// LOGOUT
// =====================================

router.post("/logout", async (req, res) => {
    const token = req.cookies.smartstop_session;

    if (token) {
        await db.execute(
            "DELETE FROM auth_sessions WHERE token_hash = ?",
            [hashToken(token)]
        );
    }

    res.clearCookie("smartstop_session", cookieOptions);

    res.json({
        message: "Logout berhasil"
    });
});

// =====================================
// LUPA PASSWORD
// =====================================

router.post("/forgot-password", async (req, res) => {
    const email = normalizeEmail(req.body?.email);

    const [rows] = await db.execute(
        `SELECT id FROM users
         WHERE email = ?
         AND status = 'aktif'
         AND email_verified_at IS NOT NULL`,
        [email]
    );

    if (rows.length) {
        await createOTP(
            rows[0].id,
            email,
            "reset_password"
        );
    }

    res.json({
        message: "Jika akun memenuhi syarat, OTP akan dikirim"
    });
});

// =====================================
// RESET PASSWORD
// =====================================

router.post("/reset-password", async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || "");
    const password = req.body?.password;

    if (!/^\d{6}$/.test(otp) || !validPassword(password)) {
        return res.status(400).json({
            message: "OTP atau password baru tidak valid"
        });
    }

    const [rows] = await db.execute(
        `SELECT id FROM users
         WHERE email = ?
         AND status = 'aktif'
         AND email_verified_at IS NOT NULL`,
        [email]
    );

    if (!rows.length) {
        return res.status(400).json({
            message: "Permintaan reset tidak valid"
        });
    }

    const id = rows[0].id;
    const passwordHash = await bcrypt.hash(password, 12);

    const valid = await verifyOTP(
        id,
        otp,
        "reset_password",
        async conn => {
            const [result] = await conn.execute(
                `UPDATE users
                 SET password_hash = ?
                 WHERE id = ? AND status = 'aktif'`,
                [passwordHash, id]
            );

            if (!result.affectedRows) {
                throw new Error("Status akun sudah berubah");
            }

            await conn.execute(
                "DELETE FROM auth_sessions WHERE user_id = ?",
                [id]
            );
        }
    );

    if (!valid) {
        return res.status(400).json({
            message: "OTP tidak valid atau kedaluwarsa"
        });
    }

    res.clearCookie("smartstop_session", cookieOptions);

    res.json({
        message: "Password berhasil diperbarui"
    });
});

// Penanganan kesalahan
router.use((error, req, res, next) => {
    console.error(error.message);

    res.status(500).json({
        message: "Terjadi kesalahan pada server SmartStop"
    });
});

module.exports = router;