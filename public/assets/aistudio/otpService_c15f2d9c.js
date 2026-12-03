const crypto = require("crypto");
const db = require("../db");
const { sendOTP } = require("./emailService");

if (!process.env.OTP_SECRET) {
    throw new Error("OTP_SECRET belum diisi di .env");
}

function hashOTP(userId, purpose, otp) {
    return crypto
        .createHmac("sha256", process.env.OTP_SECRET)
        .update(`${userId}:${purpose}:${otp}`)
        .digest("hex");
}

async function createOTP(userId, email, purpose) {
    const conn = await db.getConnection();
    const otp = String(
        crypto.randomInt(0, 1000000)
    ).padStart(6, "0");

    try {
        await conn.beginTransaction();

        await conn.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [userId]
        );

        const [recent] = await conn.execute(
            `SELECT id FROM email_otps
             WHERE user_id = ? AND purpose = ?
             AND created_at >
                 DATE_SUB(NOW(), INTERVAL 60 SECOND)`,
            [userId, purpose]
        );

        if (recent.length > 0) {
            await conn.rollback();
            return false;
        }

        await conn.execute(
            `UPDATE email_otps
             SET used_at = NOW()
             WHERE user_id = ?
             AND purpose = ?
             AND used_at IS NULL`,
            [userId, purpose]
        );

        await conn.execute(
            `INSERT INTO email_otps
             (user_id, otp_hash, purpose, expires_at)
             VALUES (?, ?, ?,
                 DATE_ADD(NOW(), INTERVAL 5 MINUTE))`,
            [userId, hashOTP(userId, purpose, otp), purpose]
        );

        await conn.commit();

    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }

    await sendOTP(email, otp, purpose);
    return true;
}

async function verifyOTP(userId, otp, purpose, action) {
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        await conn.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [userId]
        );

        const [rows] = await conn.execute(
            `SELECT * FROM email_otps
             WHERE user_id = ?
             AND purpose = ?
             AND used_at IS NULL
             AND expires_at > NOW()
             AND attempts < 5
             ORDER BY id DESC
             LIMIT 1 FOR UPDATE`,
            [userId, purpose]
        );

        if (rows.length === 0) {
            await conn.rollback();
            return false;
        }

        const record = rows[0];

        await conn.execute(
            `UPDATE email_otps
             SET attempts = attempts + 1
             WHERE id = ?`,
            [record.id]
        );

        const expected = Buffer.from(record.otp_hash);
        const actual = Buffer.from(
            hashOTP(userId, purpose, otp)
        );

        const valid =
            expected.length === actual.length &&
            crypto.timingSafeEqual(expected, actual);

        if (!valid) {
            await conn.commit();
            return false;
        }

        await conn.execute(
            `UPDATE email_otps
             SET used_at = NOW()
             WHERE id = ?`,
            [record.id]
        );

        if (action) {
            await action(conn);
        }

        await conn.commit();
        return true;

    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
}

module.exports = {
    createOTP,
    verifyOTP
};