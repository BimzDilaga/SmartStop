const db = require("./db");
const bcrypt = require("bcryptjs");

async function createAdmin() {
    try {
        const name = process.env.ADMIN_NAME;
        const email = process.env.ADMIN_EMAIL
            ?.trim().toLowerCase();
        const password = process.env.ADMIN_PASSWORD;

        if (!name || !email || !password) {
            throw new Error(
                "Konfigurasi admin belum lengkap di .env"
            );
        }

        if (
            password.length < 12 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            throw new Error(
                "Password admin minimal 12 karakter dan maksimal 72 byte"
            );
        }

        const [existing] = await db.execute(
            "SELECT id FROM users WHERE role = 'admin'"
        );

        if (existing.length > 0) {
            console.log("Akun admin sudah tersedia.");
            return;
        }

        const passwordHash = await bcrypt.hash(
            password, 12
        );

        const [result] = await db.execute(
            `INSERT INTO users
            (name, email, password_hash,
             role, category, status)
            VALUES (?, ?, ?,
            'admin', 'umum', 'aktif')`,
            [name, email, passwordHash]
        );

        console.log("Admin berhasil dibuat!");
        console.log("ID:", result.insertId);
        console.log("Email:", email);

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await db.end();
    }
}

createAdmin();