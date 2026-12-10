"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Header, useDialog, useToast } from "./ui";
import { api, fmtAt, fmtDate } from "@/lib/client";
import type { Gallery } from "@/lib/types";

type Me = { admin: boolean; configured: boolean; devBlob: boolean; memory: boolean };
type Row = { gallery: Gallery; total: number; in: number; out: number; cover: string };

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
    <main className="wrap narrow">
      <h1>Acceso fotógrafo</h1>
      {!configured ? (
        <p className="note">Falta configurar la variable <code>ADMIN_PASSWORD</code> en Vercel (Settings → Environment Variables) y volver a desplegar.</p>
      ) : (
        <form
          className="stackf"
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
          <label htmlFor="pw">Contraseña</label>
          <input id="pw" name="pw" type="password" autoComplete="current-password" required autoFocus />
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        </form>
      )}
    </main>
  );
}

export function DevNotice({ me }: { me: Me }) {
  if (!me.memory && !me.devBlob) return null;
  return (
    <p className="note">
      Modo de prueba local: {me.memory && "los datos se guardan en memoria y se borran al reiniciar"}
      {me.memory && me.devBlob && "; "}
      {me.devBlob && "las fotos no se suben a Vercel Blob"}. En Vercel conecta Blob y Upstash Redis.
    </p>
  );
}

export function Logout() {
  return (
    <button className="lnk" onClick={async () => { await api("/api/admin/login", { method: "DELETE" }); location.href = "/admin"; }}>
      Salir
    </button>
  );
}

export default function AdminHome() {
  const { me, reload } = useMe();
  const { toast, node: toastNode } = useToast();
  const { ask, node: dlgNode } = useDialog();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const loadRows = useCallback(() => {
    api<{ galleries: Row[] }>("/api/admin/galleries").then((r) => setRows(r.galleries)).catch((e) => toast(e.message));
  }, [toast]);
  useEffect(() => {
    if (me?.admin) loadRows();
  }, [me?.admin, loadRows]);

  const toggleSel = (id: string) => setSel((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const exitSelect = () => { setSelecting(false); setSel(new Set()); };

  async function deleteSelected() {
    const chosen = (rows || []).filter((r) => sel.has(r.gallery.id));
    const photos = chosen.reduce((n, r) => n + r.total, 0);
    const names = chosen.slice(0, 3).map((r) => "“" + r.gallery.title + "”").join(", ") + (chosen.length > 3 ? ` y ${chosen.length - 3} más` : "");
    if ((await ask(`¿Borrar ${chosen.length} ${chosen.length === 1 ? "galería" : "galerías"} (${names}) con ${photos} fotos en total? Los enlaces de esos clientes dejarán de funcionar. No se puede deshacer.`, { yes: "Borrar todo" })) === null) return;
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

  if (!me) return <><Header /><main className="wrap"><p className="sub">Cargando…</p></main></>;
  if (!me.admin) return <><Header /><Login configured={me.configured} onDone={reload} /></>;

  return (
    <>
      <Header right={<Logout />} />
      <main className="wrap">
        <DevNotice me={me} />
        <div className="head">
          <div>
            <h1>Galerías</h1>
            <p className="sub">Crea una galería por sesión, sube las fotos y envía el enlace privado a tu cliente.</p>
          </div>
        </div>
        <form
          className="new"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;
            setBusy(true);
            try {
              const r = await api<{ gallery: Gallery }>("/api/admin/galleries", { method: "POST", json: { title: v("title"), client: v("client"), date: v("date"), limit: v("limit") } });
              location.href = "/admin/g/" + r.gallery.id;
            } catch (x) {
              toast((x as Error).message);
              setBusy(false);
            }
          }}
        >
          <div><label htmlFor="nT">Título de la sesión</label><input id="nT" name="title" type="text" required placeholder="Boda Ana y Luis" /></div>
          <div><label htmlFor="nC">Cliente</label><input id="nC" name="client" type="text" placeholder="Ana Martínez" /></div>
          <div><label htmlFor="nD">Fecha</label><input id="nD" name="date" type="date" /></div>
          <div><label htmlFor="nL">Fotos incluidas</label><input id="nL" name="limit" type="number" min="0" placeholder="Ej. 30" /></div>
          <button className="btn" disabled={busy}>Crear galería</button>
        </form>
        {!rows ? (
          <p className="sub">Cargando galerías…</p>
        ) : rows.length ? (
          <>
          <div className="selbar" role="toolbar" aria-label="Selección de galerías">
            {!selecting ? (
              <button className="btn ghost" onClick={() => setSelecting(true)}>Seleccionar para borrar</button>
            ) : (
              <>
                <span className="counts"><strong>{sel.size}</strong> seleccionadas</span>
                <button className="btn ghost" onClick={() => setSel(sel.size === rows.length ? new Set() : new Set(rows.map((r) => r.gallery.id)))}>
                  {sel.size === rows.length ? "Quitar todas" : `Seleccionar las ${rows.length}`}
                </button>
                <button className="btn danger" disabled={!sel.size || deleting} onClick={deleteSelected}>
                  {deleting ? "Borrando…" : `Borrar ${sel.size} ${sel.size === 1 ? "galería" : "galerías"}`}
                </button>
                <button className="btn ghost" onClick={exitSelect}>Listo</button>
              </>
            )}
          </div>
          <div className="grid">
            {rows.map(({ gallery: g, total, in: i, out: o, cover }) => (
              <Link
                key={g.id}
                className={"card" + (selecting ? " selecting" : "") + (sel.has(g.id) ? " sel" : "")}
                href={"/admin/g/" + g.id}
                aria-pressed={selecting ? sel.has(g.id) : undefined}
                onClick={(e) => { if (selecting) { e.preventDefault(); toggleSel(g.id); } }}
              >
                {selecting && <span className="selmark" aria-hidden="true">{sel.has(g.id) && "✓"}</span>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <div className="cv">{cover && <img src={cover} alt="" loading="lazy" />}</div>
                <h3>{g.title}</h3>
                <p>{[g.client, fmtDate(g.date)].filter(Boolean).join(" · ")}</p>
                <p>{total} fotos · {i} elegidas · {o} descartadas</p>
                {g.sent && <span className="tag">Selección enviada {fmtAt(g.sent.at)}</span>}
              </Link>
            ))}
          </div>
          </>
        ) : (
          <div className="empty">Aún no hay galerías. Crea la primera arriba.</div>
        )}
      </main>
      {dlgNode}
      {toastNode}
    </>
  );
}
