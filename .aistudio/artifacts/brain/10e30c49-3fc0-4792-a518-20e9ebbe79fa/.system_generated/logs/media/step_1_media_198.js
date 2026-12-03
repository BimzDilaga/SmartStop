const nodemailer = require("nodemailer");

async function sendOTP(email, otp, purpose) {
    // Mode pengujian lokal
    if (
        process.env.NODE_ENV === "development" &&
        process.env.OTP_MODE === "console"
    ) {
        console.log("\n===== SMARTSTOP OTP =====");
        console.log("Email :", email);
        console.log("Kode  :", otp);
        console.log("Tujuan:", purpose);
        console.log("Berlaku selama 5 menit");
        console.log("=========================\n");
        return;
    }

    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD
        }
    });

    await transporter.sendMail({
        from: process.env.SMTP_FROM,
        to: email,
        subject: "Kode Verifikasi SmartStop",
        text: `Kode OTP Anda adalah ${otp}. 
Kode berlaku selama 5 menit. 
Jangan bagikan kode ini kepada siapa pun.`
    });
}

module.exports = { sendOTP };