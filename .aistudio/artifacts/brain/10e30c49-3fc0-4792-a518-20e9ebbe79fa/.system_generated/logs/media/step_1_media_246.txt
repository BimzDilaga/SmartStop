import React, { useRef, useState } from "react";
import { smartStopApi } from "../services/smartstopApi.js";
import { matches, newId } from "./data.js";
import { Badge, DataTable, Field, Filter, PageHeading, Panel, Search, Stats, TableFooter, useEditor } from "./ui.jsx";
const api = smartStopApi.admin.stops;
function focusEditor(ref) {
  ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  ref.current?.querySelector("input,select")?.focus({ preventScroll: true });
}

export default function StopsPage({
    data,
    save,
    guard,
    onDirty,
    removeStop,
    notify
}) {
  const blank = () => ({ id: "", name: "", type: "Halte portabel", area: "Banyumas", address: "", lat: "", lng: "", verified: false });
  const { draft, change, reset, dirty } = useEditor(blank(), onDirty);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [area, setArea] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  const results = data.stops.filter(stop => matches(search, stop.id, stop.name, stop.address) && (!type || stop.type === type) && (!area || stop.area === area));
  const pages = Math.max(1, Math.ceil(results.length / 8));
  const shownPage = Math.min(page, pages);
  const visible = results.slice((shownPage - 1) * 8, shownPage * 8);
  const uses = data.routes.filter(route => route.stopIds.includes(draft.id));
  const begin = record => !busy && guard(() => { reset(record); setError(""); focusEditor(form); });
 async function submit(event) {
    event.preventDefault();

    if (busy) return;

    if (!draft.name.trim()) {
        notify(
            "Nama titik singgah wajib diisi.",
            "warning"
        );
        return;
    }

    if ((draft.lat === "") !== (draft.lng === "")) {
        notify(
            "Isi latitude dan longitude bersama-sama, atau kosongkan keduanya.",
            "warning"
        );
        return;
    }

    const record = {
        ...draft,
        id: draft.id || newId("HLT"),
        name: draft.name.trim(),
        verified: false
    };

    setBusy(true);
    setError("");

    try {
        const stored = draft.id
            ? await api.update(draft.id, record)
            : await api.create(record);

        save(
            "stops",
            stored,
            "Data titik singgah berhasil disimpan ke MySQL."
        );

        reset(stored);

    } catch (err) {
        notify(
            err.message || "Gagal menyimpan halte.",
            "error"
        );
    } finally {
        setBusy(false);
    }
}
  async function deactivate(stop) {
    if (
        busy ||
        !window.confirm(`Nonaktifkan ${stop.name}?`)
    ) return;

    setBusy(true);
    setError("");

    try {
        await api.remove(stop.id);

        removeStop(stop.id);

        if (draft.id === stop.id) {
            reset(blank());
        }

    } catch (err) {
        notify(
            err.message || "Gagal menonaktifkan halte.",
            "error"
        );
    } finally {
        setBusy(false);
    }
}
  return <>
    <PageHeading title="Titik Singgah" description="Kelola nama, urutan, dan petunjuk lokasi halte." action={<button disabled={busy} className="admin-button" onClick={() => begin(blank())}>+ Tambah titik</button>} />
    <Stats items={[["Entri halte", data.stops.length, "Data titik singgah tersimpan"], ["Arah pergi", data.routes.filter(route => route.direction === "Pergi").reduce((sum, route) => sum + route.stopIds.length, 0), "Bulupitu → Bukateja"], ["Arah pulang", data.routes.filter(route => route.direction === "Pulang").reduce((sum, route) => sum + route.stopIds.length, 0), "Bukateja → Bulupitu"], ["Arah perjalanan", data.routes.length, "Urutan lengkap di Kelola Rute"]]} />
    <Panel title="Daftar titik singgah" description="Cari lokasi dan lengkapi petunjuk titik naik." className="admin-list-panel"><div className="admin-filters"><Search value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Cari nama terminal atau titik singgah" /><Filter label="Filter jenis lokasi" value={type} onChange={value => { setType(value); setPage(1); }} options={[["", "Semua jenis"], "Terminal bus", "Halte portabel"]} /><Filter label="Filter wilayah halte" value={area} onChange={value => { setArea(value); setPage(1); }} options={[["", "Semua wilayah"], "Banyumas", "Purbalingga"]} /></div>
      <DataTable columns={[{ key: "code", label: "Kode" }, { key: "name", label: "Nama lokasi" }, { key: "type", label: "Jenis" }, { key: "area", label: "Wilayah" }, { key: "status", label: "Titik naik" }, { key: "action", label: "Aksi" }]} rows={visible.map(stop => ({ id: stop.id, selected: stop.id === draft.id, code: <strong className="admin-accent">{stop.id}</strong>, name: <strong>{stop.name}</strong>, type: stop.type, area: stop.area, status: <Badge>{stop.verified ? "Terverifikasi" : "Belum diverifikasi"}</Badge>, action: <div className="admin-inline-actions"><button disabled={busy} className="admin-text-button" aria-label={"Ubah halte " + stop.id} onClick={() => begin(stop)}>Ubah</button><button disabled={busy} className="admin-text-button" onClick={() => guard(() => deactivate(stop))}>Nonaktifkan</button></div> }))} /><TableFooter count={visible.length} total={results.length} page={shownPage} pages={pages} onPage={setPage} /></Panel>
    <div className="admin-two-columns"><Panel title={draft.id ? "Ubah titik singgah" : "Tambah titik singgah"} description={draft.id ? draft.id + " · " + draft.name : "Tambahkan titik singgah baru ke database."}><form className="admin-editor" ref={form} onSubmit={submit}><fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:"grid",gap:"16px"}}>
      <div className="admin-field-row"><Field label="Nama titik singgah"><input required maxLength={100} value={draft.name} onChange={event => change({ name: event.target.value })} /></Field><Field label="Jenis lokasi"><select value={draft.type} onChange={event => change({ type: event.target.value })}><option>Halte portabel</option><option>Terminal bus</option></select></Field></div>
      <Field label="Wilayah"><select value={draft.area} onChange={event => change({ area: event.target.value })}><option>Banyumas</option><option>Purbalingga</option></select></Field>
      <Field label="Alamat / petunjuk titik naik"><textarea rows={3} maxLength={500} placeholder="Tambahkan petunjuk lokasi setelah diverifikasi." value={draft.address} onChange={event => change({ address: event.target.value })} /></Field>
      <div className="admin-field-row"><Field label="Latitude"><input type="number" step="any" min="-90" max="90" placeholder="Belum diisi" value={draft.lat} onChange={event => change({ lat: event.target.value })} /></Field><Field label="Longitude"><input type="number" step="any" min="-180" max="180" placeholder="Belum diisi" value={draft.lng} onChange={event => change({ lng: event.target.value })} /></Field></div>
      {error && <p className="admin-form-error" role="alert">{error}</p>}<p className="admin-form-hint">{dirty ? "Ada perubahan yang belum disimpan." : "Data tersimpan di database setelah berhasil disimpan."}</p><div className="admin-form-actions"><button className="admin-button secondary" type="button" onClick={() => begin(data.stops.find(stop => stop.id === draft.id) || blank())}>Batal</button><button className="admin-button" type="submit">{busy ? "Menyimpan..." : "Simpan"}</button></div></fieldset>
    </form></Panel><Panel title="Verifikasi lokasi"><div className="admin-callout"><strong>Lokasi belum dikonfirmasi</strong><p>Koordinat dan petunjuk titik naik perlu diperiksa sebelum digunakan sebagai informasi resmi.</p></div><h3 className="admin-subheading">Daftar pemeriksaan</h3><ol className="admin-checklist"><li>Nama lokasi sesuai di lapangan</li><li>Koordinat titik naik akurat</li><li>Petunjuk mudah dipahami</li><li>Akses penumpang aman</li></ol><p className="admin-accent">{uses.length ? "Digunakan pada " + uses.map(route => route.id).join(", ") : "Belum digunakan pada rute"}</p><p className="admin-form-hint">Verifikasi lokasi resmi akan ditangani melalui layanan backend.</p></Panel></div>
  </>;
}
