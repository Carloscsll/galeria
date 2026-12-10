"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Header, copyText, useDialog, useToast } from "./ui";
import { DevNotice, Login, Logout, useMe } from "./AdminHome";
import { Progress, ProofSheet } from "./ProofSheet";
import { api, baseName, fmtAt, fmtDate, resize, slug } from "@/lib/client";
import type { GalleryPayload, Photo } from "@/lib/types";

export default function AdminGallery({ id }: { id: string }) {
  const { me, reload } = useMe();
  const { toast, node: toastNode } = useToast();
  const { ask, node: dlgNode } = useDialog();
  const [data, setData] = useState<GalleryPayload | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState("");
  const [over, setOver] = useState(false);
  const [wm, setWm] = useState(true);
  const [editing, setEditing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api<GalleryPayload>("/api/admin/galleries/" + id).then(setData).catch((e) => (e.status === 404 ? setMissing(true) : toast(e.message)));
  }, [id, toast]);

  useEffect(() => {
    if (!me?.admin) return;
    load();
    try { setWm(localStorage.getItem("cc-wm") !== "0"); } catch {}
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    const t = setInterval(onFocus, 30000);
    return () => { document.removeEventListener("visibilitychange", onFocus); clearInterval(t); };
  }, [me?.admin, load]);

  // Avisar antes de salir si hay una subida en curso.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  if (!me) return <><Header /><main className="wrap"><p className="sub">Cargando…</p></main></>;
  if (!me.admin) return <><Header /><Login configured={me.configured} onDone={reload} /></>;
  if (missing) return <><Header right={<Logout />} /><main className="wrap"><div className="empty"><h1>Galería no encontrada</h1><Link href="/admin">← Volver a galerías</Link></div></main></>;
  if (!data) return <><Header right={<Logout />} /><main className="wrap"><p className="sub">Cargando galería…</p></main></>;

  const { gallery: g, photos, picks } = data;
  const link = typeof window !== "undefined" ? `${location.origin}/g/${g.token}` : "";
  const chosen = photos.filter((p) => picks[p.id]?.s === "in");

  async function uploadFiles(files: File[]) {
    files = files.filter((f) => f.type.startsWith("image/"));
    if (!files.length) return toast("Elige archivos de imagen (JPG, PNG, WebP o HEIC)");
    let ok = 0, bad = 0, lastErr = "";
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setBusy(`Subiendo ${i + 1} de ${files.length}: ${f.name}`);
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
    toast(`${ok} fotos subidas${bad ? ` · ${bad} con error: ${lastErr}` : ""}`);
    load();
  }

  async function delPhoto(p: Photo) {
    if ((await ask(`¿Borrar la foto ${p.name}? No se puede deshacer.`, { yes: "Borrar" })) === null) return;
    await api(`/api/admin/galleries/${g.id}/photos/${p.id}`, { method: "DELETE" }).then(() => toast("Foto borrada"), (e) => toast(e.message));
    load();
  }

  async function delMany(ids: string[]): Promise<boolean> {
    const chosenN = ids.filter((id) => picks[id]?.s === "in").length;
    const warn = chosenN ? ` ${chosenN} de ellas están elegidas por el cliente.` : "";
    if ((await ask(`¿Borrar ${ids.length} ${ids.length === 1 ? "foto" : "fotos"}?${warn} No se puede deshacer.`, { yes: `Borrar ${ids.length}` })) === null) return false;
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
    if ((await ask(`¿Borrar “${g.title}” y sus ${photos.length} fotos? No se puede deshacer.`, { yes: "Borrar todo" })) === null) return;
    setBusy("Borrando galería…");
    try {
      await api("/api/admin/galleries/" + g.id, { method: "DELETE" });
      location.href = "/admin";
    } catch (e) {
      setBusy("");
      toast((e as Error).message);
    }
  }

  return (
    <>
      <Header right={<Logout />} />
      <main className="wrap">
        <DevNotice me={me} />
        <div className="head">
          <div>
            <Link className="lnk" href="/admin">← Galerías</Link>
            <h1>{g.title}</h1>
            <p className="sub">{[g.client, fmtDate(g.date)].filter(Boolean).join(" · ")}</p>
          </div>
          <Progress photos={photos} picks={picks} limit={g.limit} />
        </div>

        {editing && (
          <form
            className="new"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;
              try {
                await api("/api/admin/galleries/" + g.id, { method: "PATCH", json: { title: v("title"), client: v("client"), date: v("date"), limit: v("limit") } });
                setEditing(false);
                toast("Datos guardados");
                load();
              } catch (x) {
                toast((x as Error).message);
              }
            }}
          >
            <div><label htmlFor="eT">Título de la sesión</label><input id="eT" name="title" type="text" required defaultValue={g.title} /></div>
            <div><label htmlFor="eC">Cliente</label><input id="eC" name="client" type="text" defaultValue={g.client} /></div>
            <div><label htmlFor="eD">Fecha</label><input id="eD" name="date" type="date" defaultValue={g.date} /></div>
            <div><label htmlFor="eL">Fotos incluidas</label><input id="eL" name="limit" type="number" min="0" defaultValue={g.limit || ""} /></div>
            <div className="row"><button className="btn">Guardar</button><button type="button" className="btn ghost" onClick={() => setEditing(false)}>Cancelar</button></div>
          </form>
        )}

        <div
          className={"drop" + (over ? " over" : "")}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); uploadFiles([...e.dataTransfer.files]); }}
        >
          <p>Arrastra fotos aquí o pulsa “Elegir fotos”. Se suben en versión web de 2000 px para la selección; tus originales no salen de tu equipo.</p>
          <div className="row center">
            <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>Elegir fotos</button>
            <label className="check">
              <input type="checkbox" checked={wm} onChange={(e) => { setWm(e.target.checked); try { localStorage.setItem("cc-wm", e.target.checked ? "1" : "0"); } catch {} }} />
              Marca de agua “Carlos Casillas Fotografía”
            </label>
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { uploadFiles([...(e.target.files || [])]); e.target.value = ""; }} />
        </div>

        <div className="tools">
          <span className="code">Enlace del cliente: <b>{link}</b></span>
          <button className="btn ghost" onClick={() => copyText(link, toast, ask, "Enlace copiado")}>Copiar enlace</button>
          <a className="btn ghost" href={`/g/${g.token}`} target="_blank" rel="noreferrer">Ver como cliente</a>
          <button className="btn ghost" disabled={!chosen.length} onClick={() => copyText(chosen.map((p) => p.name).join(", "), toast, ask, "Nombres copiados")}>Copiar nombres elegidos (Lightroom)</button>
          <button className="btn ghost" onClick={() => setEditing((x) => !x)}>Editar datos</button>
          <button className="btn ghost" onClick={delGallery}>Borrar galería</button>
        </div>

        {g.sent && (
          <p className="note"><strong>Selección enviada {fmtAt(g.sent.at)}</strong> · {g.sent.n} fotos{g.sent.msg && <> — “{g.sent.msg}”</>}</p>
        )}
        {busy && <p className="note" role="status">{busy}</p>}

        <ProofSheet photos={photos} picks={picks} admin onDelete={delPhoto} onBulkDelete={delMany} empty="Arrastra tus fotos aquí arriba para empezar." />
      </main>
      {dlgNode}
      {toastNode}
    </>
  );
}
