const crypto = require("crypto");
const db = require("../db");

function hashToken(token) {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}

async function requireAuth(req, res, next) {
    try {
        const token = req.cookies.smartstop_session;

        if (!token) {
            return res.status(401).json({
                message: "Silakan login terlebih dahulu"
            });
        }

        const [rows] = await db.execute(
            `SELECT u.id, u.name, u.email,
                    u.phone, u.role, u.category, u.status
             FROM auth_sessions s
             JOIN users u ON s.user_id = u.id
             WHERE s.token_hash = ?
             AND s.expires_at > NOW()
             AND u.status = 'aktif'`,
            [hashToken(token)]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                message: "Sesi login tidak valid atau berakhir"
            });
        }

        req.user = rows[0];
        next();

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Terjadi kesalahan autentikasi"
        });
    }
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                message: "Anda tidak memiliki hak akses"
            });
        }

        next();
    };
}

module.exports = {
    requireAuth,
    requireRole,
    hashToken
};