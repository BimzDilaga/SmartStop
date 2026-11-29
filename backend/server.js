require("dotenv").config({
    path: require("path").join(__dirname, ".env")
});

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const db = require("./db");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const passengerVerificationRoutes = require("./routes/passengerVerificationRoutes");
const inboxRoutes = require("./routes/inboxRoutes");
const driverRoutes = require("./routes/driverRoutes");
const app = express();

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN,
    credentials: true
}));

app.use(express.json());
app.use(cookieParser());

// API utama
app.get("/", (req, res) => {
    res.json({
        message: "SmartStop API berjalan"
    });
});

// Tes database
app.get("/api/test-db", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT DATABASE() AS database_name"
        );

        res.json({
            success: true,
            message: "Database berhasil terhubung",
            database: rows[0].database_name
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Database gagal terhubung"
        });
    }
});

// API Authentication
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/penumpang/verifikasi", passengerVerificationRoutes);
app.use("/api/penumpang/inbox", inboxRoutes);
app.use("/api/sopir", driverRoutes);

// API Halte
app.get("/api/halte", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT id, name, type, area,
                    address, lat, lng, verified
             FROM halte
             WHERE active = TRUE
             ORDER BY name`
        );

        res.json({
            data: rows.map(row => ({
                ...row,
                verified: Boolean(row.verified)
            }))
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Gagal mengambil data halte"
        });
    }
});

// API Tarif
app.get("/api/tarif", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT category, nominal FROM tarif"
        );

        res.json({
            data: rows
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Gagal mengambil data tarif"
        });
    }
});

// Endpoint tidak ditemukan
// Bagian ini harus berada setelah seluruh route API
app.use((req, res) => {
    res.status(404).json({
        message: "Endpoint tidak ditemukan"
    });
});

// Menjalankan server
const PORT = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        await db.query("SELECT 1");

        console.log("Database MySQL berhasil terhubung!");

        app.listen(PORT, "127.0.0.1", () => {
            console.log(
                `Server berjalan di http://127.0.0.1:${PORT}`
            );
            console.log("API Authentication aktif!");
        });

    } catch (error) {
        console.error(
            "Koneksi database gagal:",
            error.message
        );

        process.exit(1);
    }
}

startServer();