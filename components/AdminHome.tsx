"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Header, useDialog, useToast } from "./ui";
import { IconCheck, IconComment, IconPlus, IconTrash } from "./icons";
import { api, fmtAt, fmtDate } from "@/lib/client";
import type { Gallery } from "@/lib/types";

type Me = { admin: boolean; configured: boolean; devBlob: boolean; memory: boolean };
type Row = { gallery: Gallery; total: number; in: number; out: number; comments: number; cover: string; hasNew: boolean; activityAt: number };

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const load = () => api<Me>("/api/admin/me").then(setMe).catch(() => setMe({ admin: false, configured: true, devBlob: false, memory: false }));
  useEffect(() => { load(); }, []);
  return { me, reload: load };
}

export function Login({ configured, onDone }: { configured: boolean; onDone: () => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="wrap">
      <div className="narrow" style={{ paddingTop: "8vh" }}>
        <h1 style={{ fontSize: 36 }}>Acceso</h1>
        <p className="meta" style={{ marginBottom: 28 }}>Panel de galerías de Carlos Casillas Fotografía.</p>
        {!configured ? (
          <div className="banner">Falta configurar la variable ADMIN_PASSWORD en Vercel (Settings → Environment Variables) y volver a desplegar.</div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErr("");
              const password = (e.currentTarget.elements.namedItem("pw") as HTMLInputElement).value;
              try {
                await api("/api/admin/login", { method: "POST", json: { password } });
                onDone();
              } catch (x) {
                setErr((x as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="field">
              <label htmlFor="pw">Contraseña</label>
              <input id="pw" name="pw" type="password" autoComplete="current-password" required autoFocus />
            </div>
            {err && <p className="err" role="alert" style={{ marginBottom: 14 }}>{err}</p>}
            <button className="btn lg" style={{ width: "100%" }} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
          </form>
        )}
      </div>
    </main>
  );
}

export function DevNotice({ me }: { me: Me }) {
  if (!me.memory && !me.devBlob) return null;
  return <p className="devnote">Modo de prueba local: los datos se guardan en memoria y las fotos no se suben a Vercel Blob.</p>;
}

export function AdminNav() {
  return (
    <>
      <Link href="/admin">Galerías</Link>
      <button onClick={async () => { await api("/api/admin/login", { method: "DELETE" }); location.href = "/admin"; }}>Salir</button>
    </>
  );
}

function NewGallery({ onCancel, toast }: { onCancel: () => void; toast: (m: string) => void }) {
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
          const r = await api<{ gallery: Gallery }>("/api/admin/galleries", {
            method: "POST",
            json: { title: v("title"), client: v("client"), date: v("date"), limit: v("limit"), message: v("message") },
          });
          location.href = "/admin/g/" + r.gallery.id;
        } catch (x) {
          toast((x as Error).message);
          setBusy(false);
        }
      }}
    >
      <h2>Nueva galería</h2>
      <p className="meta">Después podrás subir las fotos y copiar el enlace para tu cliente.</p>
      <div className="formgrid">
        <div><label htmlFor="nT">Sesión o proyecto</label><input id="nT" name="title" type="text" required placeholder="Boda Ana y Luis" autoFocus /></div>
        <div><label htmlFor="nC">Cliente</label><input id="nC" name="client" type="text" placeholder="Ana Martínez" /></div>
        <div><label htmlFor="nD">Fecha de la sesión</label><input id="nD" name="date" type="date" /></div>
        <div><label htmlFor="nL">Fotos incluidas en el paquete</label><input id="nL" name="limit" type="number" min="0" inputMode="numeric" placeholder="Sin límite" /></div>
      </div>
      <div className="field" style={{ marginTop: 14 }}>
        <label htmlFor="nM">Mensaje de bienvenida para el cliente <span className="mut">(opcional)</span></label>
        <textarea id="nM" name="message" placeholder="¡Hola! Aquí están las fotos de tu sesión. Elige tus favoritas y, si quieres algún ajuste, déjame un comentario en la foto." />
      </div>
      <div className="row end">
        <button type="button" className="btn sec" onClick={onCancel}>Cancelar</button>
        <button className="btn" disabled={busy}>{busy ? "Creando…" : "Crear galería"}</button>
      </div>
    </form>
  );
}

export default function AdminHome() {
  const { me, reload } = useMe();
  const { toast, node: toastNode } = useToast();
  const { ask, node: dlgNode } = useDialog();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const loadRows = useCallback(() => {
    api<{ galleries: Row[] }>("/api/admin/galleries").then((r) => setRows(r.galleries)).catch((e) => toast(e.message));
  }, [toast]);
  useEffect(() => {
    if (!me?.admin) return;
    loadRows();
    const onFocus = () => document.visibilityState === "visible" && loadRows();
    document.addEventListener("visibilitychange", onFocus);
    const t = setInterval(onFocus, 60000);
    return () => { document.removeEventListener("visibilitychange", onFocus); clearInterval(t); };
  }, [me?.admin, loadRows]);

  const toggleSel = (id: string) => setSel((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const exitSelect = () => { setSelecting(false); setSel(new Set()); };

  async function deleteSelected() {
    const chosen = (rows || []).filter((r) => sel.has(r.gallery.id));
    const photos = chosen.reduce((n, r) => n + r.total, 0);
    const names = chosen.slice(0, 3).map((r) => "“" + r.gallery.title + "”").join(", ") + (chosen.length > 3 ? ` y ${chosen.length - 3} más` : "");
    const ok = await ask(
      `¿Borrar ${chosen.length} ${chosen.length === 1 ? "galería" : "galerías"}?\n${names} · ${photos} fotos en total.\n\nLos enlaces de esos clientes dejarán de funcionar. No se puede deshacer.`,
      { yes: "Borrar", danger: true }
    );
    if (ok === null) return;
    setDeleting(true);
    try {
      await api("/api/admin/galleries", { method: "DELETE", json: { ids: chosen.map((r) => r.gallery.id) } });
      toast(`${chosen.length} ${chosen.length === 1 ? "galería borrada" : "galerías borradas"}`);
      exitSelect();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setDeleting(false);
      loadRows();
    }
  }

  if (!me) return <><Header /><main className="wrap"><p className="mut">Cargando…</p></main></>;
  if (!me.admin) return <><Header /><Login configured={me.configured} onDone={reload} /></>;

  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const sorted = [...(rows || [])].sort((a, b) => Number(b.hasNew) - Number(a.hasNew) || (b.hasNew ? b.activityAt - a.activityAt : 0) || b.gallery.createdAt - a.gallery.createdAt);
  const shown = q ? sorted.filter((r) => norm(r.gallery.title + " " + r.gallery.client).includes(norm(q))) : sorted;
  const fresh = sorted.filter((r) => r.hasNew);

  return (
    <>
      <Header home="/admin" right={<AdminNav />} />
      <main className="wrap">
        <DevNotice me={me} />
        <div className="phead">
          <div>
            <h1>Galerías</h1>
            {rows && <p className="meta">{rows.length} {rows.length === 1 ? "galería" : "galerías"}{fresh.length ? ` · ${fresh.length} con novedades` : ""}</p>}
          </div>
          {!creating && <button className="btn" onClick={() => setCreating(true)}><IconPlus size={18} /> Nueva galería</button>}
        </div>

        {creating && <NewGallery onCancel={() => setCreating(false)} toast={toast} />}

        {fresh.length > 0 && (
          <div className="banner new" role="status">
            <span className="dot" style={{ marginTop: 6 }} />
            <span>
              <strong>{fresh.length === 1 ? "Hay novedades en 1 galería" : `Hay novedades en ${fresh.length} galerías`}</strong>
              {": "}{fresh.slice(0, 3).map((r) => r.gallery.title).join(", ")}{fresh.length > 3 ? "…" : ""}. Se marcan como vistas al abrirlas.
            </span>
          </div>
        )}

        {!rows ? (
          <p className="mut">Cargando galerías…</p>
        ) : rows.length ? (
          <>
            <div className="selbar" role="toolbar" aria-label="Herramientas de la lista">
              {!selecting ? (
                <>
                  {rows.length > 4 && (
                    <input type="text" placeholder="Buscar por sesión o cliente" aria-label="Buscar galería" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320 }} />
                  )}
                  <span className="spacer" />
                  <button className="btn quiet" onClick={() => setSelecting(true)}><IconTrash size={17} /> Seleccionar para borrar</button>
                </>
              ) : (
                <>
                  <span className="counts"><b>{sel.size}</b> seleccionadas</span>
                  <button className="btn sec" onClick={() => setSel(sel.size === shown.length ? new Set() : new Set(shown.map((r) => r.gallery.id)))}>
                    {sel.size === shown.length ? "Quitar todas" : `Seleccionar las ${shown.length}`}
                  </button>
                  <span className="spacer" />
                  <button className="btn quiet" onClick={exitSelect}>Cancelar</button>
                  <button className="btn danger" disabled={!sel.size || deleting} onClick={deleteSelected}>
                    <IconTrash size={17} /> {deleting ? "Borrando…" : `Borrar ${sel.size || ""} ${sel.size === 1 ? "galería" : "galerías"}`}
                  </button>
                </>
              )}
            </div>
            {shown.length ? (
              <div className="grid">
                {shown.map(({ gallery: g, total, in: i, comments, cover, hasNew }) => (
                  <Link
                    key={g.id}
                    className={"card" + (sel.has(g.id) ? " sel" : "")}
                    href={"/admin/g/" + g.id}
                    aria-pressed={selecting ? sel.has(g.id) : undefined}
                    onClick={(e) => { if (selecting) { e.preventDefault(); toggleSel(g.id); } }}
                  >
                    <div className="cv">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {cover && <img src={cover} alt="" loading="lazy" />}
                      {selecting ? (
                        <span className="selmark" aria-hidden="true">{sel.has(g.id) && <IconCheck size={14} />}</span>
                      ) : hasNew ? (
                        <span className="pill new"><span className="dot" />{g.sent && g.sent.at >= g.seenAt ? "Selección enviada" : "Novedades"}</span>
                      ) : g.sent ? (
                        <span className="pill ok"><IconCheck size={13} />Enviada {fmtAt(g.sent.at)}</span>
                      ) : null}
                    </div>
                    <h3>{g.title}</h3>
                    <p>{[g.client, fmtDate(g.date)].filter(Boolean).join(" · ") || "Sin cliente"}</p>
                    <p>
                      {total} fotos · {i}{g.limit ? ` de ${g.limit}` : ""} elegidas
                      {comments > 0 && <> · <IconComment size={12} /> {comments}</>}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="empty"><p>Ninguna galería coincide con “{q}”.</p></div>
            )}
          </>
        ) : (
          !creating && (
            <div className="empty">
              <h2>Tu primera galería</h2>
              <p>Crea una galería por sesión, sube las fotos y comparte el enlace privado con tu cliente.</p>
              <button className="btn" style={{ marginTop: 16 }} onClick={() => setCreating(true)}><IconPlus size={18} /> Nueva galería</button>
            </div>
          )
        )}
      </main>
      {dlgNode}
      {toastNode}
    </>
  );
}
