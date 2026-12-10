"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Header, copyText, useDialog, useToast } from "./ui";
import { ProofSheet } from "./ProofSheet";
import { IconCheck, IconHeart, IconSend } from "./icons";
import { api, fmtAt, fmtDate, tally } from "@/lib/client";
import type { GalleryPayload, Pick, PickState, PublicGallery } from "@/lib/types";

type Data = GalleryPayload<PublicGallery>;

export default function ClientGallery({ token }: { token: string }) {
  const { toast, node: toastNode } = useToast();
  const { ask, node: dlgNode } = useDialog();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [hint, setHint] = useState(false);
  const picksRef = useRef<Record<string, Pick>>({});
  const sheetRef = useRef<HTMLDivElement>(null);
  const base = "/api/c/" + token;

  const load = useCallback(() => {
    api<Data>(base)
      .then((d) => { picksRef.current = d.picks; setData(d); })
      .catch((e) => setError(e.status === 404 ? "No encontramos esta galería. Revisa el enlace que te enviamos o pídenos uno nuevo." : "No pudimos cargar la galería. Revisa tu conexión e inténtalo de nuevo."));
  }, [base]);
  useEffect(load, [load]);
  useEffect(() => {
    try { setHint(localStorage.getItem("cc-hint-" + token) !== "0"); } catch { setHint(true); }
  }, [token]);
  const hideHint = () => { setHint(false); try { localStorage.setItem("cc-hint-" + token, "0"); } catch {} };

  // Los cambios de cada foto se envían en orden, uno tras otro, para que el último toque sea el que queda.
  const queue = useRef<Record<string, Promise<boolean>>>({});
  const save = useCallback((pid: string, patch: Partial<Pick>): Promise<boolean> => {
    const prev = picksRef.current[pid];
    const next: Pick = { s: prev?.s || "", note: prev?.note || "", at: Date.now(), ...patch };
    picksRef.current = { ...picksRef.current, [pid]: next };
    setData((d) => (d ? { ...d, picks: picksRef.current } : d));
    const run = (queue.current[pid] || Promise.resolve(true)).then(async () => {
      const cur = picksRef.current[pid] || next;
      try {
        await api(base + "/pick", { method: "POST", json: { pid, s: cur.s, note: cur.note } });
        return true;
      } catch {
        toast("No se pudo guardar. Revisa tu conexión.");
        load();
        return false;
      }
    });
    queue.current[pid] = run;
    return run;
  }, [base, toast, load]);

  if (error)
    return (
      <>
        <Header home="#" />
        <main className="wrap"><div className="empty"><h2>Galería no disponible</h2><p>{error}</p></div></main>
      </>
    );
  if (!data)
    return (
      <>
        <Header home="#" />
        <main className="wrap"><p className="mut" role="status">Cargando tu galería…</p></main>
      </>
    );

  const { gallery: g, photos, picks } = data;
  const t = tally(photos, picks);
  const lastChange = Object.values(picks).reduce((m, p) => Math.max(m, p.at || 0), 0);
  const changedSinceSent = !!g.sent && lastChange > g.sent.at;
  const cover = photos[0];
  const meta = [g.client, fmtDate(g.date)].filter(Boolean).join(" · ");

  const listText = () => {
    const ins = photos.map((p, i) => ({ p, n: i + 1 })).filter((x) => picks[x.p.id]?.s === "in");
    return `${g.title}: selección (${ins.length} fotos)\n` + ins.map((x) => `#${x.n} ${x.p.name}${picks[x.p.id]?.note ? " · " + picks[x.p.id].note : ""}`).join("\n");
  };

  async function send() {
    const lines = [
      t.i ? `Vas a enviar ${t.i} ${t.i === 1 ? "foto elegida" : "fotos elegidas"}.` : "Todavía no has elegido ninguna foto.",
      g.limit && t.i > g.limit ? `Tu paquete incluye ${g.limit}; las ${t.i - g.limit} restantes se cotizan aparte.` : "",
      g.limit && t.i < g.limit && t.i > 0 ? `Tu paquete incluye ${g.limit}; aún puedes elegir ${g.limit - t.i} más.` : "",
      t.r ? `Quedan ${t.r} sin revisar.` : "",
      "Podrás seguir haciendo cambios después de enviar.",
    ].filter(Boolean).join("\n");
    const msg = await ask(lines, { input: "textarea", label: "Mensaje para Carlos (opcional)", yes: g.sent ? "Enviar cambios" : "Enviar selección" });
    if (msg === null) return;
    try {
      const r = await api<{ sent: PublicGallery["sent"] }>(base + "/send", { method: "POST", json: { msg } });
      setData((d) => (d ? { ...d, gallery: { ...d.gallery, sent: r.sent } } : d));
      toast("Selección enviada. ¡Gracias!");
      window.scrollTo({ top: sheetRef.current?.offsetTop ?? 0, behavior: "smooth" });
    } catch {
      await ask("No se pudo enviar. Copia tu lista y mándala por mensaje:", { input: "textarea", value: listText(), readOnly: true, yes: "Listo", noCancel: true });
    }
  }

  const sticky = t.t > 0 && (
    <>
      <span className="sum"><b>{t.i}</b>{g.limit ? ` de ${g.limit}` : ""} elegidas</span>
      <button className="btn" onClick={send} disabled={!!g.sent && !changedSinceSent}>
        {g.sent && !changedSinceSent ? <><IconCheck size={17} /> Enviada</> : <><IconSend size={17} /> {g.sent ? "Enviar cambios" : "Enviar selección"}</>}
      </button>
    </>
  );

  const notice = (
    <>
      {g.sent && (
        <div className="sentnote" role="status">
          <IconCheck size={18} />
          <span>
            Enviaste tu selección el {fmtAt(g.sent.at)}.{" "}
            {changedSinceSent ? "Hiciste cambios después; pulsa “Enviar cambios” para avisar." : "Puedes seguir haciendo cambios cuando quieras."}
          </span>
        </div>
      )}
      {hint && !g.sent && t.t > 0 && (
        <div className="hintline">
          <span>
            Toca <IconHeart size={14} /> para elegir una foto o ábrela para verla en grande y dejar un comentario. Todo se guarda solo.
          </span>
          <button onClick={hideHint}>Entendido</button>
        </div>
      )}
    </>
  );

  return (
    <>
      {cover ? (
        <section className="cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover.full} alt="" />
          <div className="ct">
            <p className="mark" style={{ color: "#fff", fontSize: 18, margin: "0 0 18px" }}>Carlos Casillas<small style={{ color: "rgba(255,255,255,.75)" }}>Fotografía</small></p>
            <h1>{g.title}</h1>
            {meta && <p className="meta">{meta}</p>}
            <button className="btn lg" onClick={() => window.scrollTo({ top: (sheetRef.current?.offsetTop ?? 0) - 1, behavior: "smooth" })}>
              Ver {t.t} fotos
            </button>
          </div>
        </section>
      ) : (
        <>
          <Header home="#" />
          <div className="chead">
            <h1>{g.title}</h1>
            {meta && <p className="meta">{meta}</p>}
          </div>
        </>
      )}

      {g.message && (
        <div className="welcome">
          {g.message}
          <span className="sig">Carlos Casillas</span>
        </div>
      )}

      <div ref={sheetRef} style={{ marginTop: g.message ? 32 : 0 }}>
        <ProofSheet
          photos={photos}
          picks={picks}
          onPick={(pid, s: PickState) => { save(pid, { s }); }}
          onNote={(pid, note) => save(pid, { note })}
          sticky={sticky || undefined}
          notice={notice}
          empty={<><h2>Aún no hay fotos</h2><p>Carlos está preparando tu galería. Vuelve a abrir este enlace en un rato.</p></>}
        />
        {t.i > 0 && (
          <div className="wrap" style={{ paddingTop: 0, paddingBottom: 40, textAlign: "center" }}>
            <button className="btn quiet" onClick={() => copyText(listText(), toast, ask, "Lista copiada")}>Copiar mi lista de fotos</button>
          </div>
        )}
      </div>

      <footer className="foot">
        <span className="mark">Carlos Casillas<small>Fotografía</small></span>
      </footer>
      {dlgNode}
      {toastNode}
    </>
  );
}
