const express = require("express");
const db = require("../db");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");
const router = express.Router();

router.get("/koridor", async (req, res, next) => {
    try {
        const [rows] = await db.execute(`
            SELECT r.id, r.name, r.direction, h.id AS stop_id, h.name AS stop_name, rh.urutan
            FROM rute r
            JOIN rute_halte rh ON rh.route_id = r.id
            JOIN halte h ON h.id = rh.stop_id AND h.active = TRUE
            WHERE r.active = TRUE AND r.status = 'Aktif'
            ORDER BY r.direction, r.id, rh.urutan
        `);
        const routes = new Map();
        for (const row of rows) {
            if (!routes.has(row.id)) routes.set(row.id, { id: row.id, name: row.name, direction: row.direction, stops: [] });
            routes.get(row.id).stops.push({ id: row.stop_id, name: row.stop_name, urutan: row.urutan });
        }
        res.json({ data: [...routes.values()] });
    } catch (error) { next(error); }
});

router.get("/jadwal", async (req, res, next) => {
    try {
        const [rows] = await db.execute(`
            SELECT j.id, r.name AS route_name, r.direction, k.name AS vehicle_name, h.day,
                   TIME_FORMAT(j.departure_time, '%H:%i') AS departure_time,
                   TIME_FORMAT(j.arrival_time, '%H:%i') AS arrival_time
            FROM jadwal j
            JOIN rute r ON r.id = j.route_id AND r.active = TRUE AND r.status = 'Aktif'
            JOIN kendaraan k ON k.id = j.vehicle_id AND k.active = TRUE
            JOIN jadwal_hari h ON h.schedule_id = j.id
            WHERE j.active = TRUE AND j.status = 'Aktif'
            ORDER BY j.departure_time, j.id, h.day
        `);
        res.json({ data: rows });
    } catch (error) { next(error); }
});

const serviceUser = [requireAuth, requireRole("penumpang", "sopir")];
router.get("/masukan", ...serviceUser, async (req, res, next) => {
    try {
        res.set("Cache-Control", "private, no-store");
        const [rows] = await db.execute(`
            SELECT id, category, subject, message, status, response, created_at
            FROM masukan WHERE user_id = ? AND active = TRUE ORDER BY id DESC LIMIT 50
        `, [req.user.id]);
        res.json({ data: rows });
    } catch (error) { next(error); }
});

router.post("/masukan", ...serviceUser, async (req, res, next) => {
    const origin = req.get("origin");
    if (origin && origin !== (process.env.FRONTEND_ORIGIN || "http://127.0.0.1:5178")) {
        return res.status(403).json({ message: "Origin tidak diizinkan." });
    }
    const { category } = req.body || {};
    const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!["Kritik", "Saran", "Keluhan", "Lainnya"].includes(category) || !subject ||
        subject.length > 150 || !message || message.length > 5000) {
        return res.status(400).json({ message: "Isi kategori, judul (maksimal 150 karakter), dan pesan (maksimal 5000 karakter)." });
    }
    try {
        await db.execute("INSERT INTO masukan (user_id, category, subject, message) VALUES (?, ?, ?, ?)",
            [req.user.id, category, subject, message]);
        res.status(201).json({ message: "Laporan terkirim." });
    } catch (error) { next(error); }
});

router.use((error, req, res, next) => {
    console.error("Layanan SmartStop:", error.code || error.message);
    res.status(500).json({ message: "Gagal memproses layanan SmartStop." });
});

module.exports = router;
