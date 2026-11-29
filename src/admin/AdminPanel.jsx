import React, { useEffect, useRef, useState } from "react";
import DashboardPage, { getDashboard } from "./DashboardPage.jsx";
import AccountsPage from "./Accounts.jsx";
import SchedulesPage from "./SchedulesPage.jsx";
import RoutesPage from "./RoutesPage.jsx";
import StopsPage from "./StopsPage.jsx";
import VehiclesPage from "./VehiclesPage.jsx";
import FaresPage from "./FaresPage.jsx";
import { smartStopApi } from "../services/smartstopApi.js";
import FeedbackPage from "./FeedbackPage.jsx";
import VerificationPage from "./VerificationPage.jsx";
import InformationPage from "./InformationPage.jsx";
import { createAdminData } from "./data.js";
import { AdminDialog, Icon } from "./ui.jsx";
import "./admin.css";

const tabs = [
    ["dashboard", "Dashboard", "dashboard"],
    ["jadwal", "Kelola Jadwal", "clock"],
    ["rute", "Kelola Rute", "route"],
    ["halte", "Titik Singgah", "pin"],
    ["kendaraan", "Kelola Kendaraan", "bus"],
    ["tarif", "Kelola Tarif", "ticket"],
    ["informasi", "Info Layanan", "globe"],
    ["masukan", "Kritik dan Saran", "message"],
    ["akun", "Kelola Akun", "user"],
    ["verifikasi", "Verifikasi Pendidikan", "user"]
];
const currentPage = () => tabs.some(([id]) => id === location.hash.split("/")[1]) ? location.hash.split("/")[1] : "dashboard";

export default function AdminPanel({ onExit }) {
  const [page, setPage] = useState(currentPage);
  const [data, setData] = useState(createAdminData);
  const [stopsLoading, setStopsLoading] = useState(true);
  const [stopsError, setStopsError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [notice, setToast] = useState(null);

function setNotice(message, type = "success") {
    setToast(message ? { message, type } : null);
}
  const [menuOpen, setMenuOpen] = useState(false);
  const [intent, setIntent] = useState(null);
  const content = useRef(null);
  useEffect(() => {
    const update = () => setPage(currentPage());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    document.title = `${tabs.find(([id]) => id === page)?.[1]} · Admin SmartStop`;
    window.scrollTo(0, 0);
    content.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [page]);
 useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => {
        setToast(null);
    }, 5000);

    return () => clearTimeout(timer);
}, [notice]);
  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

useEffect(() => {
    let cancelled = false;

    async function loadStops() {
        try {
            const [stops, routes] = await Promise.all([
                smartStopApi.admin.stops.list(),
                smartStopApi.admin.routes.list()
            ]);

            if (!cancelled) {
                setData(current => ({
                    ...current,
                    stops,
                    routes
                }));
            }

        } catch (error) {
            if (!cancelled) {
                setStopsError(error.message);
            }
        } finally {
            if (!cancelled) {
                setStopsLoading(false);
            }
        }
    }

    loadStops();

    return () => {
        cancelled = true;
    };
}, []);

function removeStop(id) {
    setData(current => ({
        ...current,
        stops: current.stops.filter(
            stop => stop.id !== id
        )
    }));

    setNotice("Halte berhasil dinonaktifkan.");
}

const context = {
    data,
    save,
    navigate,
    guard,
    onDirty: setDirty,
    ask: setConfirmation,
    notify: setNotice,
    intent,
    removeStop
};
  function guard(action) {
    if (!dirty) { action(); return; }
    setConfirmation({ title: "Buang perubahan yang belum disimpan?", description: "Perubahan pada formulir ini belum masuk ke draf demo.", label: "Buang perubahan", action: () => { setDirty(false); action(); } });
  }
  function navigate(next, nextIntent = null) {
    setMenuOpen(false);
    guard(() => {
      setIntent(nextIntent);
      location.hash = next === "dashboard" ? "admin" : "admin/" + next;
      setPage(next);
    });
  }
  function save(collection, record, message = "Draf tersimpan di demo. Belum mengubah website.") {
    setData(current => ({ ...current, [collection]: current[collection].some(item => item.id === record.id)
      ? current[collection].map(item => item.id === record.id ? structuredClone(record) : item)
      : [...current[collection], structuredClone(record)] }));
    setNotice(message);
  }
  const [newFeedback, setNewFeedback] = useState(0);

useEffect(() => {
    let cancelled = false;

    async function loadFeedbackCount() {
        try {
            const result = await getDashboard();

            if (!cancelled) {
                setNewFeedback(
                    result.statistics.new_feedback
                );
            }

        } catch (error) {
            console.error(
                "Gagal mengambil jumlah masukan:",
                error
            );

            if (!cancelled) {
                setNewFeedback(0);
            }
        }
    }

    loadFeedbackCount();

    return () => {
        cancelled = true;
    };
}, [page, notice]);
  const navigation = <nav className="admin-navigation" aria-label="Menu admin">{tabs.map(([id, text, icon]) => <a href={id === "dashboard" ? "#admin" : "#admin/" + id} key={id} aria-current={page === id ? "page" : undefined} onClick={event => { event.preventDefault(); navigate(id); }}><Icon name={icon} /><span>{text}</span>{id === "masukan" && newFeedback > 0 && <span className="admin-nav-count">{newFeedback}</span>}</a>)}</nav>;
  

  return <div className="admin-shell">
    <a className="admin-skip" href="#admin-content" onClick={event => { event.preventDefault(); content.current.querySelector("h1")?.focus(); }}>Langsung ke konten admin</a>
    <aside className="admin-sidebar"><a className="admin-brand" href="#admin" onClick={event => { event.preventDefault(); navigate("dashboard"); }}><span className="admin-brand-icon"><Icon name="bus" /></span><span><strong>SmartStop</strong><small>PURWOKERTO</small></span></a>
      {navigation}
      <div className="admin-sidebar-bottom"><div className="admin-user-card"><span className="admin-avatar"><Icon name="user" /></span><div><strong>Admin SmartStop</strong><span>Admin Operasional · demo</span></div></div><button className="admin-logout" onClick={() => guard(onExit)}><Icon name="logout" />Keluar</button></div>
    </aside>
    <div className="admin-main">
      <header className="admin-topbar"><button className="admin-mobile-menu" aria-label="Buka menu admin" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Icon name="menu" /></button><p>SmartStop <span>/ Panel admin / Purwokerto</span></p><div><a className="admin-view-site" href="#beranda" target="_blank" rel="noreferrer"><Icon name="external" /><span>Lihat Website</span></a><span className="admin-topbar-user"><span className="admin-avatar"><Icon name="user" /></span><strong>Admin SmartStop</strong></span></div></header>
      <main className="admin-content" id="admin-content" ref={content}>
        <div className="admin-page" key={page}>
          {page === "dashboard" && <DashboardPage {...context} />}
          {page === "jadwal" && <SchedulesPage {...context} />}
          {page === "rute" && (
    stopsLoading
        ? <p>Memuat data rute...</p>
        : stopsError
            ? <p role="alert">{stopsError}</p>
            : <RoutesPage
                {...context}
                removeRoute={id => {
                    setData(current => ({
                        ...current,
                        routes: current.routes.filter(
                            route => route.id !== id
                        )
                    }));
                }}
            />
)}
          {page === "halte" && <StopsPage {...context} />}
          {page === "kendaraan" && <VehiclesPage {...context} />}
          {page === "tarif" && <FaresPage {...context} />}
          {page === "informasi" && <InformationPage {...context} />}
          {page === "masukan" && <FeedbackPage {...context} />}
          {page === "verifikasi" && <VerificationPage {...context} />}
        </div>
      </main>
    </div>
    <div
    className={
        "admin-toast" +
        (notice ? " is-visible " + notice.type : "")
    }
    role={notice?.type === "error" ? "alert" : "status"}
    aria-atomic="true"
>
    {notice && (
        <>
            <span className="admin-toast-icon">
                {notice.type === "success" ? "✓" : "!"}
            </span>

            <div className="admin-toast-content">
                <strong>
                    {notice.type === "error"
                        ? "Terjadi kesalahan"
                        : notice.type === "warning"
                            ? "Perhatian"
                            : "Berhasil"}
                </strong>

                <p>{notice.message}</p>
            </div>

            <button
                type="button"
                aria-label="Tutup pemberitahuan"
                onClick={() => setToast(null)}
            >
                ×
            </button>
        </>
    )}
</div>
    <AdminDialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu admin" description="Panel operasional SmartStop.">{navigation}<button className="admin-logout" onClick={() => { setMenuOpen(false); guard(onExit); }}><Icon name="logout" />Keluar dari demo</button></AdminDialog>
    <AdminDialog open={Boolean(confirmation)} onClose={() => setConfirmation(null)} title={confirmation?.title || "Konfirmasi"} description={confirmation?.description || "Tinjau perubahan demo."}>
      <div className="admin-confirm-copy">{confirmation?.body}</div><div className="admin-form-actions"><button className="admin-button secondary" onClick={() => setConfirmation(null)}>Batal</button><button className="admin-button" onClick={() => { const action = confirmation.action; setConfirmation(null); action(); }}>{confirmation?.label || "Lanjutkan"}</button></div>
    </AdminDialog>
  </div>;
}
