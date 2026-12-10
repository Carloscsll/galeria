"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Header, copyText, useDialog, useToast } from "./ui";
import { AdminNav, DevNotice, Login, useMe } from "./AdminHome";
import { Progress, ProofSheet } from "./ProofSheet";
import { IconArrowLeft, IconComment, IconEye, IconHeart, IconLink, IconMore, IconUpload, IconX } from "./icons";
import { api, baseName, fmtAt, fmtDate, resize, slug } from "@/lib/client";
import type { Gallery, GalleryPayload, Photo } from "@/lib/types";

type Tab = "photos" | "comments" | "notes";

export default function AdminGallery({ id }: { id: string }) {
  const { me, reload } = useMe();
  const { toast, node: toastNode } = useToast();
  const { ask, node: dlgNode } = useDialog();
  const [data, setData] = useState<GalleryPayload | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState("");
  const [pct, setPct] = useState(0);
  const [over, setOver] = useState(false);
  const [wm, setWm] = useState(true);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<Tab>("photos");
  const [menu, setMenu] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [since, setSince] = useState<number | null>(null); // última visita anterior (para el aviso de novedades)
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    return api<GalleryPayload>("/api/admin/galleries/" + id)
      .then((d) => { setData(d); return d; })
      .catch((e) => { if (e.status === 404) setMissing(true); else toast(e.message); return null; });
  }, [id, toast]);

  useEffect(() => {
    if (!me?.admin) return;
    load().then((d) => {
      if (!d) return;
      setSince(d.gallery.activityAt > d.gallery.seenAt ? d.gallery.seenAt : null);
      api("/api/admin/galleries/" + id, { method: "PATCH", json: { seen: true } }).catch(() => {});
    });
    try { setWm(localStorage.getItem("cc-wm") !== "0"); } catch {}
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    const t = setInterval(onFocus, 30000);
    return () => { document.removeEventListener("visibilitychange", onFocus); clearInterval(t); };
  }, [me?.admin, load, id]);

  // Mientras la tienes abierta, lo que haga el cliente ya lo estás viendo.
  useEffect(() => {
    if (data && data.gallery.activityAt > data.gallery.seenAt)
      api("/api/admin/galleries/" + id, { method: "PATCH", json: { seen: true } }).catch(() => {});
  }, [data, id]);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [menu]);

  const onOpened = useCallback(() => setOpenId(null), []);

  if (!me) return <><Header /><main className="wrap"><p className="mut">Cargando…</p></main></>;
  if (!me.admin) return <><Header /><Login configured={me.configured} onDone={reload} /></>;
  if (missing)
    return (
      <>
        <Header home="/admin" right={<AdminNav />} />
        <main className="wrap"><div className="empty"><h2>Galería no encontrada</h2><p>Puede que la hayas borrado.</p><Link className="btn sec" href="/admin" style={{ marginTop: 16 }}>Volver a galerías</Link></div></main>
      </>
    );
  if (!data) return <><Header home="/admin" right={<AdminNav />} /><main className="wrap"><p className="mut">Cargando galería…</p></main></>;

  const { gallery: g, photos, picks } = data;
  const link = typeof window !== "undefined" ? `${location.origin}/g/${g.token}` : "";
  const chosen = photos.filter((p) => picks[p.id]?.s === "in");
  const commented = photos.filter((p) => picks[p.id]?.note);
  const num = new Map(photos.map((p, i) => [p.id, i + 1]));
  const changedSince = since === null ? [] : photos.filter((p) => (picks[p.id]?.at || 0) > since);
  const meta = [g.client, fmtDate(g.date), `${photos.length} fotos`].filter(Boolean).join(" · ");

  async function uploadFiles(files: File[]) {
    files = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!files.length) return toast("Elige archivos de imagen (JPG, PNG o WebP)");
    setTab("photos");
    let ok = 0, bad = 0, lastErr = "";
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setBusy(`Subiendo ${i + 1} de ${files.length} · ${f.name}`);
      setPct((i / files.length) * 100);
      try {
        const full = await resize(f, 2000, 0.86, wm);
        const th = await resize(f, 700, 0.8, wm, 600_000);
        const fd = new FormData();
        fd.append("full", full.blob, "full.jpg");
        fd.append("th", th.blob, "th.jpg");
        fd.append("name", baseName(f.name));
        fd.append("slug", slug(f.name));
        fd.append("w", String(th.w));
        fd.append("h", String(th.h));
        await api(`/api/admin/galleries/${g.id}/photos`, { method: "POST", body: fd });
        ok++;
        if (ok % 5 === 0) load();
      } catch (e) {
        console.error(e);
        bad++;
        const msg = (e as Error).message || "";
        lastErr = /decod|source image|InvalidState|EncodingError/i.test(msg) || (e as Error).name === "InvalidStateError"
          ? `${f.name} no se pudo leer (si es HEIC, expórtala como JPG)`
          : msg;
      }
    }
    setBusy("");
    setPct(0);
    toast(`${ok} ${ok === 1 ? "foto subida" : "fotos subidas"}${bad ? ` · ${bad} con error: ${lastErr}` : ""}`);
    load();
  }

  async function delPhoto(p: Photo) {
    if ((await ask(`¿Borrar la foto ${p.name}? No se puede deshacer.`, { yes: "Borrar", danger: true })) === null) return;
    await api(`/api/admin/galleries/${g.id}/photos/${p.id}`, { method: "DELETE" }).then(() => toast("Foto borrada"), (e) => toast(e.message));
    load();
  }

  async function delMany(ids: string[]): Promise<boolean> {
    const chosenN = ids.filter((pid) => picks[pid]?.s === "in").length;
    const warn = chosenN ? `\n${chosenN} ${chosenN === 1 ? "está elegida" : "están elegidas"} por el cliente.` : "";
    if ((await ask(`¿Borrar ${ids.length} ${ids.length === 1 ? "foto" : "fotos"}?${warn}\nNo se puede deshacer.`, { yes: `Borrar ${ids.length}`, danger: true })) === null) return false;
    setBusy(`Borrando ${ids.length} fotos…`);
    try {
      const r = await api<{ deleted: number }>(`/api/admin/galleries/${g.id}/photos`, { method: "DELETE", json: { ids } });
      toast(`${r.deleted} ${r.deleted === 1 ? "foto borrada" : "fotos borradas"}`);
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    } finally {
      setBusy("");
      load();
    }
  }

  async function delGallery() {
    setMenu(false);
    if ((await ask(`¿Borrar “${g.title}” y sus ${photos.length} fotos?\nEl enlace del cliente dejará de funcionar. No se puede deshacer.`, { yes: "Borrar galería", danger: true })) === null) return;
    setBusy("Borrando galería…");
    try {
      await api("/api/admin/galleries/" + g.id, { method: "DELETE" });
      location.href = "/admin";
    } catch (e) {
      setBusy("");
      toast((e as Error).message);
    }
  }

  const copyNames = () => copyText(chosen.map((p) => p.name).join(", "), toast, ask, `${chosen.length} nombres copiados`);
  const commentsText = () =>
    `${g.title}: comentarios del cliente\n\n` +
    commented.map((p) => `#${num.get(p.id)} ${p.name}${picks[p.id]?.s === "in" ? " (elegida)" : ""}\n${picks[p.id].note}`).join("\n\n");

  return (
    <>
      <Header home="/admin" right={<AdminNav />} />
      <main className="wrap">
        <DevNotice me={me} />
        <Link className="back" href="/admin"><IconArrowLeft size={16} /> Galerías</Link>
        <div className="phead">
          <div>
            <h1>{g.title}</h1>
            <p className="meta">{meta}</p>
          </div>
          <div className="actions">
            <a className="btn sec" href={`/g/${g.token}`} target="_blank" rel="noreferrer"><IconEye size={18} /> Ver como cliente</a>
            <button className="btn" onClick={() => copyText(link, toast, ask, "Enlace copiado")}><IconLink size={18} /> Copiar enlace</button>
            <div className="menu" ref={menuRef}>
              <button className="btn sec icon" aria-label="Más opciones" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><IconMore size={18} /></button>
              {menu && (
                <div className="pop" role="menu">
                  <button role="menuitem" onClick={() => { setMenu(false); setEditing(true); }}>Editar datos de la galería</button>
                  <button role="menuitem" disabled={!chosen.length} onClick={() => { setMenu(false); copyNames(); }}>Copiar nombres elegidos (Lightroom)</button>
                  <button role="menuitem" disabled={!commented.length} onClick={() => { setMenu(false); copyText(commentsText(), toast, ask, "Comentarios copiados"); }}>Copiar comentarios</button>
                  <button role="menuitem" className="dang" onClick={delGallery}>Borrar galería</button>
                </div>
              )}
            </div>
          </div>
        </div>

        {editing && <EditForm g={g} onClose={() => setEditing(false)} onSaved={(ng) => { setData((d) => (d ? { ...d, gallery: { ...d.gallery, ...ng } } : d)); setEditing(false); toast("Datos guardados"); }} toast={toast} />}

        {(() => {
          const sentNew = !!g.sent && since !== null && g.sent.at > since;
          const isNew = since !== null && (changedSince.length > 0 || sentNew);
          if (!g.sent && !isNew) return null;
          return (
            <div className={"banner" + (isNew ? " new" : "")} role="status">
              {isNew && <span className="dot" style={{ marginTop: 6 }} />}
              <span>
                {isNew && <strong>Nuevo desde tu última visita · </strong>}
                {g.sent ? (
                  <>
                    <strong>{sentNew ? "El cliente envió su selección" : "Selección enviada"}</strong> el {fmtAt(g.sent.at)} ({g.sent.n} {g.sent.n === 1 ? "foto" : "fotos"})
                    {isNew && changedSince.length > 0 && <> · cambios en {changedSince.length} {changedSince.length === 1 ? "foto" : "fotos"}</>}
                  </>
                ) : (
                  <>El cliente hizo cambios en {changedSince.length} {changedSince.length === 1 ? "foto" : "fotos"}; todavía no envía su selección.</>
                )}
                {g.sent?.msg && <span style={{ display: "block", whiteSpace: "pre-wrap", marginTop: 6, color: "var(--ink)" }}>“{g.sent.msg}”</span>}
              </span>
            </div>
          );
        })()}

        <div className="tabs" role="tablist" aria-label="Secciones de la galería">
          <button role="tab" aria-selected={tab === "photos"} onClick={() => setTab("photos")}>Fotos <span className="n">{photos.length}</span></button>
          <button role="tab" aria-selected={tab === "comments"} onClick={() => setTab("comments")}>Comentarios del cliente <span className="n">{commented.length}</span></button>
          <button role="tab" aria-selected={tab === "notes"} onClick={() => setTab("notes")}>Notas y mensaje{g.notes && <span className="dot" style={{ background: "var(--faint)", width: 6, height: 6 }} />}</button>
        </div>

        <div hidden={tab !== "photos"}>
          <div
            className={"drop" + (photos.length ? " compact" : "") + (over ? " over" : "")}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) uploadFiles([...e.dataTransfer.files]); }}
          >
            {busy ? (
              <div style={{ flex: "1 1 100%" }} role="status">
                <span className="small">{busy}</span>
                {pct > 0 && <div className="progress"><i style={{ width: pct + "%" }} /></div>}
              </div>
            ) : (
              <>
                {!photos.length && <h2 style={{ fontSize: 17 }}>Sube las fotos de la sesión</h2>}
                <p>Arrastra fotos aquí o elígelas de tu equipo. Se suben en versión web (2000 px); tus originales no salen de tu computadora.</p>
                <button className="btn" onClick={() => fileRef.current?.click()}><IconUpload size={18} /> Subir fotos</button>
                <label className="check">
                  <input type="checkbox" checked={wm} onChange={(e) => { setWm(e.target.checked); try { localStorage.setItem("cc-wm", e.target.checked ? "1" : "0"); } catch {} }} />
                  Marca de agua
                </label>
              </>
            )}
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { uploadFiles([...(e.target.files || [])]); e.target.value = ""; }} />
          </div>

          {photos.length > 0 && (
            <div className="row" style={{ marginBottom: 20, justifyContent: "space-between" }}>
              <Progress photos={photos} picks={picks} limit={g.limit} />
              {chosen.length > 0 && <button className="btn quiet" onClick={copyNames}>Copiar nombres elegidos</button>}
            </div>
          )}

          <ProofSheet
            photos={photos}
            picks={picks}
            admin
            onDelete={delPhoto}
            onBulkDelete={delMany}
            openId={openId}
            onOpened={onOpened}
            empty={null}
          />
        </div>

        <div hidden={tab !== "comments"}>
          {commented.length ? (
            <>
              <div className="row" style={{ marginBottom: 8 }}>
                <p className="meta" style={{ margin: 0 }}>Comentarios que dejó el cliente en cada foto.</p>
                <span className="spacer" />
                <button className="btn quiet" onClick={() => copyText(commentsText(), toast, ask, "Comentarios copiados")}>Copiar todos</button>
              </div>
              <div className="clist">
                {commented.map((p) => {
                  const k = picks[p.id]?.s;
                  return (
                    <div className="citem" key={p.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.th} alt={`Foto ${num.get(p.id)}`} onClick={() => { setTab("photos"); setOpenId(p.id); }} />
                      <div>
                        <div className="who">
                          <strong style={{ color: "var(--ink)" }}>{p.name}</strong>
                          <span>Foto {num.get(p.id)}</span>
                          {k === "in" && <span className="pill"><IconHeart size={12} filled /> Elegida</span>}
                          {k === "out" && <span className="pill"><IconX size={12} /> Descartada</span>}
                          {(since !== null && (picks[p.id]?.at || 0) > since) && <span className="pill new">Nuevo</span>}
                          <span>{fmtAt(picks[p.id]?.at)}</span>
                        </div>
                        <p>{picks[p.id].note}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="empty">
              <IconComment size={28} />
              <h2 style={{ marginTop: 10 }}>Sin comentarios todavía</h2>
              <p>Cuando el cliente deje un comentario en una foto (por ejemplo, “en blanco y negro”), aparecerá aquí.</p>
            </div>
          )}
        </div>

        <div hidden={tab !== "notes"}>
          <NotesForm key={g.id} g={g} toast={toast} onSaved={(ng) => setData((d) => (d ? { ...d, gallery: { ...d.gallery, notes: ng.notes, message: ng.message } } : d))} />
        </div>
      </main>
      {dlgNode}
      {toastNode}
    </>
  );
}

function EditForm({ g, onClose, onSaved, toast }: { g: Gallery; onClose: () => void; onSaved: (g: Gallery) => void; toast: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;
        setBusy(true);
        try {
          const r = await api<{ gallery: Gallery }>("/api/admin/galleries/" + g.id, { method: "PATCH", json: { title: v("title"), client: v("client"), date: v("date"), limit: v("limit") } });
          onSaved(r.gallery);
        } catch (x) {
          toast((x as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Datos de la galería</h2>
      <p className="meta">El cliente ve el título, su nombre y la fecha.</p>
      <div className="formgrid">
        <div><label htmlFor="eT">Sesión o proyecto</label><input id="eT" name="title" type="text" required defaultValue={g.title} autoFocus /></div>
        <div><label htmlFor="eC">Cliente</label><input id="eC" name="client" type="text" defaultValue={g.client} /></div>
        <div><label htmlFor="eD">Fecha de la sesión</label><input id="eD" name="date" type="date" defaultValue={g.date} /></div>
        <div><label htmlFor="eL">Fotos incluidas en el paquete</label><input id="eL" name="limit" type="number" min="0" inputMode="numeric" placeholder="Sin límite" defaultValue={g.limit || ""} /></div>
      </div>
      <div className="row end" style={{ marginTop: 18 }}>
        <button type="button" className="btn sec" onClick={onClose}>Cancelar</button>
        <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}

function NotesForm({ g, toast, onSaved }: { g: Gallery; toast: (m: string) => void; onSaved: (g: Gallery) => void }) {
  const [notes, setNotes] = useState(g.notes);
  const [message, setMessage] = useState(g.message);
  const [saved, setSaved] = useState({ notes: g.notes, message: g.message });
  const [status, setStatus] = useState<"" | "saving" | "saved">("");
  const dirty = notes !== saved.notes || message !== saved.message;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async () => {
    setStatus("saving");
    try {
      const r = await api<{ gallery: Gallery }>("/api/admin/galleries/" + g.id, { method: "PATCH", json: { notes, message } });
      setSaved({ notes: r.gallery.notes, message: r.gallery.message });
      setNotes(r.gallery.notes);
      setMessage(r.gallery.message);
      setStatus("saved");
      onSaved(r.gallery);
    } catch (e) {
      setStatus("");
      toast((e as Error).message);
    }
  };

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); save(); }}
      onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); save(); } }}
      style={{ maxWidth: 760 }}
    >
      <div className="panel">
        <h2>Notas privadas</h2>
        <p className="meta">Solo tú las ves: pendientes de edición, acuerdos con el cliente, paquete, pagos, fecha de entrega…</p>
        <textarea aria-label="Notas privadas" value={notes} maxLength={5000} onChange={(e) => { setNotes(e.target.value); setStatus(""); }} placeholder={"Ej.\n- Paquete de 30 fotos, anticipo pagado\n- Entregar antes del 20 de enero\n- Retocar piel en retratos"} style={{ minHeight: 180 }} />
      </div>
      <div className="panel">
        <h2>Mensaje para el cliente</h2>
        <p className="meta">Aparece al abrir la galería, debajo de la portada. Déjalo vacío si no quieres mostrar nada.</p>
        <textarea aria-label="Mensaje para el cliente" value={message} maxLength={1500} onChange={(e) => { setMessage(e.target.value); setStatus(""); }} placeholder="¡Hola! Aquí están las fotos de tu sesión. Elige tus favoritas y, si quieres algún ajuste, déjame un comentario en la foto." />
      </div>
      <div className="row">
        <button className="btn" disabled={!dirty || status === "saving"}>{status === "saving" ? "Guardando…" : "Guardar"}</button>
        <span className="saved" role="status">{status === "saved" && !dirty ? "Guardado" : dirty ? "Cambios sin guardar" : ""}</span>
      </div>
    </form>
  );
}
