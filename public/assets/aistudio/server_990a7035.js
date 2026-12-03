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
app.use("/api/layanan", require("./routes/mobileServiceRoutes"));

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

app.get("/api/rute/cari", async (req, res) => {
    try {
        const { asal, tujuan } = req.query;

        if (
            typeof asal !== "string" ||
            typeof tujuan !== "string" ||
            !asal || !tujuan ||
            asal === tujuan
        ) {
            return res.status(400).json({
                message: "Halte asal dan tujuan tidak valid"
            });
        }

        const [rows] = await db.execute(`
            SELECT
                r.id,
                r.name AS route_name,
                r.direction,
                h.id AS stop_id,
                h.name AS stop_name,
                h.active AS stop_active,
                rh.urutan
            FROM rute r
            JOIN rute_halte a
                ON a.route_id = r.id
            JOIN rute_halte b
                ON b.route_id = r.id
            JOIN rute_halte rh
                ON rh.route_id = r.id
            JOIN halte h
                ON h.id = rh.stop_id
            WHERE r.active = TRUE
                AND r.status = 'Aktif'
                AND a.stop_id = ?
                AND b.stop_id = ?
                AND a.urutan < b.urutan
                AND rh.urutan BETWEEN
                    a.urutan AND b.urutan
            ORDER BY r.id, rh.urutan
        `, [asal, tujuan]);

        const routes = new Map();

        for (const row of rows) {
            if (!routes.has(row.id)) {
                routes.set(row.id, {
                    id: row.id,
                    name: row.route_name,
                    direction: row.direction,
                    available: true,
                    stops: []
                });
            }

            const route = routes.get(row.id);

            if (!row.stop_active) {
                route.available = false;
            }

            route.stops.push({
                id: row.stop_id,
                name: row.stop_name,
                urutan: row.urutan
            });
        }

        res.json({
            data: [...routes.values()]
                .filter(r => r.available)
                .map(({ available, ...route }) => route)
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Gagal mencari rute"
        });
    }
});
app.use("/api/penumpang/bus", require("./routes/passengerBusRoutes"));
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

if (require.main === module) {
    startServer();
}

module.exports = app;
