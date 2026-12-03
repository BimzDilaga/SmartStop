import React, {
    useEffect,
    useRef,
    useState
} from "react";

const BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:5000/api"
).replace(/\/+$/, "");

const API = BASE_URL + "/penumpang/verifikasi";

const categories = {
    pelajar: "Pelajar",
    mahasiswa: "Mahasiswa"
};

const colors = {
    Menunggu: "#b45309",
    Disetujui: "#15803d",
    Ditolak: "#dc2626",
    Dicabut: "#dc2626"
};

const styles = {
    card: {
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: 16,
        padding: 24,
        marginBottom: 20,
        color: "#172033"
    },

    field: {
        display: "flex",
        flexDirection: "column",
        gap: 8,
        marginBottom: 18,
        fontSize: 14,
        fontWeight: 600
    },

    input: {
        width: "100%",
        boxSizing: "border-box",
        padding: 12,
        border: "1px solid #cbd5e1",
        borderRadius: 8,
        background: "#ffffff",
        color: "#172033",
        fontSize: 14
    },

    button: {
        background: "#2148e0",
        border: 0,
        borderRadius: 8,
        padding: "12px 20px",
        color: "#ffffff",
        fontWeight: 600,
        cursor: "pointer"
    },

    history: {
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        padding: 16,
        marginTop: 12
    }
};

async function request(options = {}) {
    const response = await fetch(API, {
        ...options,
        credentials: "include",
        cache: "no-store"
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "Permintaan gagal."
        );
    }

    return result.data;
}

function formatDate(value) {
    if (!value) return "-";

    return new Date(value).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta"
    });
}

export default function PassengerVerification() {

    const [items, setItems] = useState([]);

    const [category, setCategory] = useState("pelajar");
    const [institution, setInstitution] = useState("");
    const [studentNumber, setStudentNumber] = useState("");
    const [file, setFile] = useState(null);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    const [error, setError] = useState("");
    const [loadError, setLoadError] = useState("");
    const [success, setSuccess] = useState("");

    const fileInput = useRef(null);

    const activeVerification = items.find(
        item => item.status === "Disetujui"
    );

    const pendingVerification = items.find(
        item => item.status === "Menunggu"
    );

    const canSubmit =
        !activeVerification &&
        !pendingVerification &&
        !loading &&
        !loadError;

    // =====================================
    // READ - RIWAYAT VERIFIKASI
    // =====================================

    async function loadVerification() {
        setLoading(true);
        setLoadError("");

        try {
            const data = await request();
            setItems(data);

        } catch (err) {
            setLoadError(err.message);

        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadVerification();
    }, []);

    // =====================================
    // VALIDASI FILE
    // =====================================

    function selectFile(event) {
        const selected = event.target.files?.[0];

        setFile(null);
        setError("");
        setSuccess("");

        if (!selected) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "application/pdf"
        ];

        if (!allowedTypes.includes(selected.type)) {
            setError(
                "Dokumen harus berformat JPG, JPEG, PNG, atau PDF."
            );

            event.target.value = "";
            return;
        }

        if (selected.size > 5 * 1024 * 1024) {
            setError("Ukuran dokumen maksimal 5 MB.");

            event.target.value = "";
            return;
        }

        setFile(selected);
    }

    // =====================================
    // CREATE - KIRIM PENGAJUAN
    // =====================================

    async function submit(event) {
        event.preventDefault();

        if (busy || !canSubmit) return;

        setError("");
        setSuccess("");

        if (
            !institution.trim() ||
            !studentNumber.trim()
        ) {
            setError("Lengkapi seluruh data pendidikan.");
            return;
        }

        if (!file) {
            setError(
                "Silakan unggah kartu pelajar atau KTM."
            );
            return;
        }

        const formData = new FormData();

        formData.append("category", category);

        formData.append(
            "institution",
            institution.trim()
        );

        formData.append(
            "student_number",
            studentNumber.trim()
        );

        formData.append("document", file);

        setBusy(true);

        try {
            const stored = await request({
                method: "POST",
                body: formData
            });

            setItems(current => [
                stored,
                ...current
            ]);

            setSuccess(
                "Pengajuan berhasil dikirim. Silakan tunggu pemeriksaan admin."
            );

            setInstitution("");
            setStudentNumber("");
            setFile(null);

            if (fileInput.current) {
                fileInput.current.value = "";
            }

        } catch (err) {
            setError(err.message);

        } finally {
            setBusy(false);
        }
    }

    return (
        <section style={{ marginTop: 24 }}>

            <div style={styles.card}>
                <h2 style={{ marginTop: 0 }}>
                    Verifikasi Pendidikan
                </h2>

                <p style={{ color: "#64748b" }}>
                    Ajukan verifikasi kartu pelajar atau
                    KTM untuk mendapatkan tarif khusus
                    pendidikan SmartStop.
                </p>

                <div style={{
                    background: "#eff6ff",
                    padding: 16,
                    borderRadius: 12,
                    margin: "20px 0"
                }}>
                    <small>Kategori pendidikan</small>

                    <h3 style={{
                        margin: "8px 0",
                        color: "#2148e0"
                    }}>
                        {activeVerification
                            ? categories[
                                activeVerification.category
                            ]
                            : loading || loadError
                                ? "Belum diketahui"
                                : "Umum"}
                    </h3>

                    {activeVerification
                        ? "Verifikasi pendidikan aktif."
                        : "Tarif khusus tersedia setelah verifikasi disetujui."}
                </div>

                {loading && (
                    <p>Memuat data verifikasi...</p>
                )}

                {loadError && (
                    <p role="alert" style={{ color: "#dc2626" }}>
                        {loadError}
                    </p>
                )}

                {pendingVerification && (
                    <div style={{
                        background: "#fffbeb",
                        color: "#92400e",
                        borderRadius: 8,
                        padding: 16,
                        marginBottom: 16
                    }}>
                        <strong>
                            Pengajuan sedang diperiksa
                        </strong>

                        <p>
                            Silakan tunggu hasil pemeriksaan
                            admin. Kamu belum dapat
                            mengajukan verifikasi baru.
                        </p>
                    </div>
                )}

                {activeVerification && (
                    <div style={{
                        background: "#f0fdf4",
                        color: "#15803d",
                        borderRadius: 8,
                        padding: 16,
                        marginBottom: 16
                    }}>
                        <strong>Verifikasi disetujui</strong>

                        <p>
                            Kamu telah mendapatkan hak
                            tarif khusus pendidikan.
                        </p>
                    </div>
                )}

                {error && (
                    <p role="alert" style={{
                        background: "#fef2f2",
                        color: "#dc2626",
                        padding: 12,
                        borderRadius: 8
                    }}>
                        {error}
                    </p>
                )}

                {success && (
                    <p role="status" style={{
                        background: "#f0fdf4",
                        color: "#15803d",
                        padding: 12,
                        borderRadius: 8
                    }}>
                        {success}
                    </p>
                )}

                {canSubmit && (
                    <form onSubmit={submit}>

                        <label style={styles.field}>
                            Kategori pendidikan

                            <select
                                style={styles.input}
                                disabled={busy}
                                value={category}
                                onChange={event => {
                                    setCategory(event.target.value);
                                }}
                            >
                                <option value="pelajar">
                                    Pelajar
                                </option>

                                <option value="mahasiswa">
                                    Mahasiswa
                                </option>
                            </select>
                        </label>

                        <label style={styles.field}>
                            {category === "pelajar"
                                ? "Nama sekolah"
                                : "Nama universitas"}

                            <input
                                style={styles.input}
                                required
                                disabled={busy}
                                maxLength={150}
                                value={institution}
                                placeholder="Nama instansi pendidikan"
                                onChange={event => {
                                    setInstitution(event.target.value);
                                }}
                            />
                        </label>

                        <label style={styles.field}>
                            {category === "pelajar"
                                ? "Nomor Induk Siswa (NIS)"
                                : "Nomor Induk Mahasiswa (NIM)"}

                            <input
                                style={styles.input}
                                required
                                disabled={busy}
                                maxLength={50}
                                value={studentNumber}
                                placeholder="Masukkan nomor identitas"
                                onChange={event => {
                                    setStudentNumber(event.target.value);
                                }}
                            />
                        </label>

                        <label style={styles.field}>
                            Upload kartu identitas

                            <input
                                ref={fileInput}
                                style={styles.input}
                                type="file"
                                required
                                disabled={busy}
                                accept=".jpg,.jpeg,.png,.pdf"
                                onChange={selectFile}
                            />

                            <small style={{
                                color: "#64748b",
                                fontWeight: 400
                            }}>
                                JPG, JPEG, PNG, atau PDF.
                                Maksimal 5 MB.
                            </small>
                        </label>

                        {file && (
                            <p style={{ color: "#15803d" }}>
                                File dipilih: {file.name}
                            </p>
                        )}

                        <p style={{
                            fontSize: 13,
                            color: "#64748b"
                        }}>
                            Dokumen digunakan untuk
                            pemeriksaan kategori pendidikan
                            oleh admin SmartStop.
                        </p>

                        <button
                            type="submit"
                            style={{
                                ...styles.button,
                                opacity: busy ? 0.6 : 1
                            }}
                            disabled={busy}
                        >
                            {busy
                                ? "Mengirim pengajuan..."
                                : "Ajukan verifikasi"}
                        </button>
                    </form>
                )}

                <button
                    type="button"
                    disabled={loading || busy}
                    onClick={loadVerification}
                    style={{
                        ...styles.button,
                        background: "#eef2ff",
                        color: "#2148e0",
                        marginTop: 16
                    }}
                >
                    Refresh status
                </button>
            </div>

            {/* RIWAYAT PENGAJUAN */}

            <div style={styles.card}>
                <h3 style={{ marginTop: 0 }}>
                    Riwayat Verifikasi
                </h3>

                {!loading &&
                    !loadError &&
                    items.length === 0 && (
                        <p>
                            Belum ada pengajuan verifikasi.
                        </p>
                    )}

                {items.map(item => (
                    <article
                        key={item.id}
                        style={styles.history}
                    >
                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: 12
                        }}>
                            <strong>
                                {categories[item.category]}
                            </strong>

                            <strong style={{
                                color: colors[item.status]
                            }}>
                                {item.status}
                            </strong>
                        </div>

                        <p>{item.institution}</p>

                        <small style={{ color: "#64748b" }}>
                            Diajukan: {
                                formatDate(item.created_at)
                            }
                        </small>

                        {item.admin_note && (
                            <p>
                                <strong>Catatan admin:</strong>
                                {" "}
                                {item.admin_note}
                            </p>
                        )}

                        {item.revoke_reason && (
                            <p>
                                <strong>Alasan pencabutan:</strong>
                                {" "}
                                {item.revoke_reason}
                            </p>
                        )}

                        {item.status === "Ditolak" && (
                            <p style={{ color: "#dc2626" }}>
                                Silakan perbaiki dokumen
                                dan ajukan verifikasi ulang
                                jika tidak ada pengajuan aktif.
                            </p>
                        )}
                    </article>
                ))}
            </div>
        </section>
    );
}