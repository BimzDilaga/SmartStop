import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import loginPoster from "../assets/poster-29.png";
import registerPoster from "../assets/poster-30.png";
import studentPoster from "../assets/poster-31.png";
import recoveryPoster from "../assets/poster-32.png";
import Portal from "./Portal.jsx";
import AdminPanel from "./admin/AdminPanel.jsx";
import { smartStopApi, createApiClient } from "./services/smartstopApi.js";

const authHttp = createApiClient({ baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000/api" });
import "../assets/index.css";

const screens = {
  masuk: ["Selamat datang kembali", "Masuk ke akunmu untuk melanjutkan.", "Masuk"],
  daftar: ["Buat akun SmartStop", "Daftar untuk memulai perjalananmu.", "Buat akun"],
  pulihkan: ["Pulihkan kata sandi", "Masukkan email yang terdaftar di SmartStop.", "Kirim kode OTP"]
};

function currentMode() {
  const fragment = location.hash.slice(1);
  return Object.hasOwn(screens, fragment) ? fragment : "masuk";
}

function validateCard(event) {
  const input = event.target;
  const file = input.files[0];
  const invalid = file && (file.size > 5 * 1024 * 1024 || !/\.(png|jpe?g|pdf)$/i.test(file.name));
  input.setCustomValidity(invalid ? "Pilih JPG, PNG, atau PDF berukuran maksimal 5 MB." : "");
}

function Auth({ onEnter }) {
  const [mode, setMode] = useState(currentMode);
  const [visible, setVisible] = useState(false);
  const [student, setStudent] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef(null);
  const previousMode = useRef(mode);
  const [heading, intro, action] = screens[mode];
  const register = mode === "daftar";
  const recover = mode === "pulihkan";
  const needsCard = register && student;

  useEffect(() => {
    function navigate() {
      if (location.hash === "#akun") return;
      setMode(currentMode());
      setVisible(false);
      setStatus("");
      setPending(null);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    document.title = action + " · SmartStop";
    if (previousMode.current === mode) return;
    previousMode.current = mode;
    panel.current.querySelector("h1").focus({ preventScroll: true });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const offset = register ? 10 : -10;
    const animations = Array.from(panel.current.querySelectorAll("h1, #intro, form, .switch"), element =>
      element.animate([
        { opacity: 0.35, transform: "translateX(" + offset + "px)" },
        { opacity: 1, transform: "translateX(0)" }
      ], { duration: 240, easing: "cubic-bezier(.22,.8,.2,1)" })
    );
    return () => animations.forEach(animation => animation.cancel());
  }, [mode, action, register]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("reveal");
        observer.unobserve(entry.target);
      }
    });
    for (const part of panel.current.querySelectorAll("h1, nav, form, .switch")) {
      if (part.getBoundingClientRect().top >= innerHeight) observer.observe(part);
    }
    return () => observer.disconnect();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const email = form.querySelector("#email").value.trim().toLowerCase();
    const password = form.querySelector("#password").value;
    setBusy(true);
    setStatus("");
    try {
      if (recover) {
        await authHttp.request("auth/forgot-password", { method: "POST", body: { email } });
        setPending({ email, purpose: "reset" });
        setStatus("Jika akun memenuhi syarat, kode OTP telah dikirim.");
      } else if (register) {
        await smartStopApi.auth.register({
          name: form.querySelector("#nama").value.trim(),
          phone: form.querySelector("#phone").value.trim(),
          email, password, category: "umum"
        });
        setPending({ email, purpose: "register" });
        setStatus("Registrasi berhasil. Masukkan kode OTP.");
      } else {
        const profile = await smartStopApi.auth.login({ email, password });
        onEnter(profile);
      }
    } catch (error) {
      setStatus(error.message || "Gagal menghubungi backend.");
    } finally {
      setBusy(false);
    }
  }

  async function submitOTP(event) {
    event.preventDefault();
    if (busy || !pending) return;
    const form = event.currentTarget;
    const otp = form.querySelector("#otp").value.trim();
    setBusy(true);
    try {
      if (pending.purpose === "reset") {
        const password = form.querySelector("#new-password").value;
        await authHttp.request("auth/reset-password", {
          method: "POST", body: { email: pending.email, otp, password }
        });
      } else {
        await smartStopApi.auth.verifyEmail(`${pending.email}:${otp}`);
      }
      setPending(null);
      if (location.hash !== "#masuk") location.hash = "masuk";
      else setStatus("Berhasil. Silakan masuk.");
    } catch (error) {
      setStatus(error.message || "Verifikasi gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function resendOTP() {
    if (busy || !pending) return;
    setBusy(true);
    try {
      if (pending.purpose === "reset") {
        await authHttp.request("auth/forgot-password", { method: "POST", body: { email: pending.email } });
      } else {
        await smartStopApi.auth.resendVerification(pending.email);
      }
      setStatus("Jika memenuhi syarat, OTP baru dikirim. Cek terminal backend untuk mode lokal.");
    } catch (error) {
      setStatus(error.message || "Gagal mengirim ulang OTP.");
    } finally {
      setBusy(false);
    }
  }

  return <>
<a className="skip" href="#akun" onClick={event => { event.preventDefault(); panel.current.querySelector("h1").focus(); }}>Langsung ke formulir</a>
  <main>
    <div className="poster"><img src={recover ? recoveryPoster : needsCard ? studentPoster : register ? registerPoster : loginPoster} alt="Ilustrasi layanan bus SmartStop" /></div>
    <section id="akun" aria-labelledby="judul">
      <div className="panel" ref={panel}>
        <a className="back-home" href="#beranda">← Beranda</a>
        <h1 id="judul" tabIndex={-1}>{heading}</h1>
        <p id="intro">{intro}</p>

        <nav aria-label="Pilihan akun"><a href="#masuk" aria-current={mode === "masuk" ? "page" : undefined}>Masuk</a><a href="#daftar" aria-current={register ? "page" : undefined}>Daftar</a></nav>
        {pending ? <form id="formulir" onSubmit={submitOTP}>
          <p>Kode OTP untuk {pending.email}</p>
          <label htmlFor="otp">Kode OTP (6 digit)</label>
          <input id="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          {pending.purpose === "reset" && <><label htmlFor="new-password">Kata sandi baru</label><input id="new-password" type="password" autoComplete="new-password" minLength={8} required /></>}
          <button className="primary" type="submit" disabled={busy}>{busy ? "Memproses..." : "Verifikasi OTP"}</button>
          <button type="button" onClick={resendOTP} disabled={busy}>Kirim ulang OTP</button>
          <p role="status" id="status">{status}</p>
        </form> : <form id="formulir" onSubmit={submit}>
          <div id="profil" hidden={!register}>
            <label htmlFor="nama">Nama lengkap</label>
            <input id="nama" required={register} autoComplete="name" placeholder="Nama sesuai identitas" />
            <label htmlFor="phone">Nomor telepon</label>
            <input id="phone" type="tel" autoComplete="tel" placeholder="08xxxxxxxxxx" />
            <label htmlFor="jenis">Jenis akun</label>
            <select id="jenis" onChange={event => setStudent(event.target.selectedIndex === 1)}><option>Umum</option><option disabled>Pelajar / Mahasiswa (belum tersedia)</option></select>
            <div id="verifikasi" hidden={!needsCard}>
              <label htmlFor="kartu">Kartu pelajar / mahasiswa</label>
              <input id="kartu" required={needsCard} disabled={!needsCard} onChange={validateCard} type="file" accept=".jpg,.jpeg,.png,.pdf" aria-describedby="format" />
              <small id="format">JPG, PNG, atau PDF · maks. 5 MB</small>
            </div>
          </div>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" placeholder="nama@email.com" required />
          <div id="sandi" hidden={recover}>
            <label htmlFor="password">Kata sandi</label>
            <div className="password"><input id="password" key={mode} disabled={recover} type={visible ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 8 : undefined} placeholder="Masukkan kata sandi" /><button id="lihat" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}>{visible ? "Sembunyikan" : "Lihat"}</button></div>
          </div>
          <a id="lupa" hidden={mode !== "masuk"} href="#pulihkan">Lupa kata sandi?</a>
          <button className="primary" id="kirim" type="submit" disabled={busy}>{busy ? "Memproses..." : action}</button>
          <p role="status" id="status">{status}</p>
        </form>}
        <p className="switch" id="alternatif">{mode === "masuk" ? <>Belum punya akun? <a href="#daftar">Daftar sekarang</a></> : <a href="#masuk">Kembali masuk</a>}</p>
        
      </div>
    </section>
  </main>
  </>;
}

function AdminLogin({ onEnter }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function handleLogin(event) {
        event.preventDefault();
        setError("");
        setBusy(true);

        try {
            const profile = await authHttp.request(
                "auth/admin/login",
                {
                    method: "POST",
                    body: { email, password }
                }
            );

            onEnter(profile);

        } catch (err) {
            setError(err.message || "Login gagal");
        } finally {
            setBusy(false);
        }
    }

    return (
        <main>
            <div className="poster">
                <img
                    src={loginPoster}
                    alt="SmartStop Admin"
                />
            </div>

            <section id="akun">
                <div className="panel">

                    <a className="back-home"
                       href="#beranda">
                        ← Beranda
                    </a>

                    <h1>Login Admin</h1>

                    <p id="intro">
                        Masuk ke dashboard administrasi
                        SmartStop.
                    </p>

                    <form onSubmit={handleLogin}>
                        <label htmlFor="admin-email">
                            Email
                        </label>

                        <input
                            id="admin-email"
                            type="email"
                            autoComplete="username"
                            value={email}
                            onChange={e =>
                                setEmail(e.target.value)}
                            required
                        />

                        <label htmlFor="admin-password">
                            Kata sandi
                        </label>

                        <input
                            id="admin-password"
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={e =>
                                setPassword(e.target.value)}
                            required
                        />

                        <button
                            className="primary"
                            type="submit"
                            disabled={busy}
                        >
                            {busy
                                ? "Memproses..."
                                : "Masuk sebagai Admin"}
                        </button>

                        <p role="status" id="status">
                            {error}
                        </p>
                    </form>

                </div>
            </section>
        </main>
    );
}

function App() {
  const [adminOpen, setAdminOpen] = useState(() => /^#admin(?:\/|$)/.test(location.hash));
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [authOpen, setAuthOpen] = useState(() => Object.hasOwn(screens, location.hash.slice(1)));

  useEffect(() => {
    const update = () => {
      setAuthOpen(Object.hasOwn(screens, location.hash.slice(1)));
      setAdminOpen(/^#admin(?:\/|$)/.test(location.hash));
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    let alive = true;
    sessionStorage.removeItem("smartstop.demoName");
    sessionStorage.removeItem("smartstop.demoCategory");
    smartStopApi.auth.me().then(profile => {
      if (alive) setUser(profile);
    }).catch(() => {
      if (alive) setUser(null);
    }).finally(() => {
      if (alive) setChecking(false);
    });
    return () => { alive = false; };
  }, []);

  function enter(profile) {
    setUser(profile);
    location.hash = "beranda";
  }

  async function leave() {
    try {
      await smartStopApi.auth.logout();
      setUser(null);
      location.hash = "beranda";
    } catch (error) {
      alert(error.message || "Gagal keluar. Coba lagi.");
    }
  }

  if (checking) return <p role="status">Memeriksa sesi SmartStop...</p>;
  // Dashboard admin masih pratinjau lokal; akses API admin harus dilindungi backend.
  if (adminOpen) {
    if (user?.role !== "admin") {
        return (
            <AdminLogin
                onEnter={profile => {
                    setUser(profile);
                    location.hash = "admin";
                }}
            />
        );
    }

    return <AdminPanel onExit={leave} />;
}
  const passengerUser =
    user?.role === "penumpang" ? user : null;

return !passengerUser && authOpen
    ? <Auth onEnter={enter} />
    : <Portal
        name={passengerUser?.name || null}
        category={passengerUser?.category || "umum"}
        onLogout={leave}
    />;
}

createRoot(document.getElementById("root")).render(<App />);
