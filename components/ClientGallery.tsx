"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Header, copyText, useDialog, useToast } from "./ui";
import { Progress, ProofSheet } from "./ProofSheet";
import { api, fmtAt, fmtDate, tally } from "@/lib/client";
import type { GalleryPayload, Pick, PickState } from "@/lib/types";

export default function ClientGallery({ token }: { token: string }) {
  const { toast, node: toastNode } = useToast();
  const { ask, node: dlgNode } = useDialog();
  const [data, setData] = useState<GalleryPayload | null>(null);
  const [error, setError] = useState("");
  const picksRef = useRef<Record<string, Pick>>({});
  const base = "/api/c/" + token;

  const load = useCallback(() => {
    api<GalleryPayload>(base)
      .then((d) => { picksRef.current = d.picks; setData(d); })
      .catch((e) => setError(e.status === 404 ? "No encontramos esta galería. Revisa el enlace que te enviamos." : "No pudimos cargar la galería. Revisa tu conexión e inténtalo de nuevo."));
  }, [base]);
  useEffect(load, [load]);

  // Los cambios de cada foto se envían en orden, uno tras otro, para que el último toque sea el que queda.
  const queue = useRef<Record<string, Promise<void>>>({});
  const save = useCallback((pid: string, patch: Partial<Pick>) => {
    const prev = picksRef.current[pid];
    const next: Pick = { s: prev?.s || "", note: prev?.note || "", at: Date.now(), ...patch };
    picksRef.current = { ...picksRef.current, [pid]: next };
    setData((d) => (d ? { ...d, picks: picksRef.current } : d));
    queue.current[pid] = (queue.current[pid] || Promise.resolve()).then(async () => {
      const cur = picksRef.current[pid] || next;
      try {
        await api(base + "/pick", { method: "POST", json: { pid, s: cur.s, note: cur.note } });
        if (patch.note !== undefined) toast("Nota guardada");
      } catch {
        toast("No se pudo guardar. Revisa tu conexión.");
        load();
      }
    });
  }, [base, toast, load]);

  if (error) return <><Header /><main className="wrap"><div className="empty"><h1>Galería no disponible</h1><p>{error}</p></div></main></>;
  if (!data) return <><Header /><main className="wrap"><p className="sub">Cargando tu galería…</p></main></>;

  const { gallery: g, photos, picks } = data;
  const t = tally(photos, picks);

  const listText = () => {
    const ins = photos.map((p, i) => ({ p, n: i + 1 })).filter((x) => picks[x.p.id]?.s === "in");
    return `${g.title} — selección (${ins.length} fotos)\n` + ins.map((x) => `#${x.n} ${x.p.name}${picks[x.p.id]?.note ? " — " + picks[x.p.id].note : ""}`).join("\n");
  };

  async function send() {
    const msg = await ask(`Vas a enviar ${t.i} fotos elegidas${t.r ? ` (quedan ${t.r} sin revisar)` : ""}.`, { input: "textarea", label: "Mensaje para el fotógrafo (opcional)", yes: "Enviar selección" });
    if (msg === null) return;
    try {
      const r = await api<{ sent: GalleryPayload["gallery"]["sent"] }>(base + "/send", { method: "POST", json: { msg } });
      setData((d) => (d ? { ...d, gallery: { ...d.gallery, sent: r.sent } } : d));
      toast("¡Selección enviada! Gracias.");
    } catch {
      await ask("No se pudo enviar. Copia tu lista y mándala por mensaje:", { input: "textarea", value: listText(), readOnly: true, yes: "Listo", noCancel: true });
    }
  }

  return (
    <>
      <Header />
      <main className="wrap">
        <div className="head">
          <div>
            <h1>{g.title}</h1>
            <p className="sub">{[g.client, fmtDate(g.date)].filter(Boolean).join(" · ")}</p>
          </div>
          <Progress photos={photos} picks={picks} limit={g.limit} />
        </div>
        <p className="note">
          Toca ✓ para elegir y ✕ para descartar. Abre una foto para verla en grande y dejar notas. Tu selección se guarda sola; cuando termines, pulsa <strong>Enviar selección</strong>.
          {g.sent && <><br />Enviaste tu selección el {fmtAt(g.sent.at)}; puedes seguir ajustándola y volver a enviarla.</>}
        </p>
        <ProofSheet
          photos={photos}
          picks={picks}
          onPick={(pid, s: PickState) => save(pid, { s })}
          onNote={(pid, note) => save(pid, { note })}
          empty="El fotógrafo aún no ha subido fotos a esta galería."
        />
      </main>
      {t.t > 0 && (
        <div className="sendbar">
          <span className="counts"><strong>{t.i}</strong> elegidas{g.limit ? ` de ${g.limit}` : ""} · {t.r} por revisar</span>
          <div className="row">
            <button className="btn ghost" onClick={() => copyText(listText(), toast, ask, "Lista copiada")}>Copiar mi lista</button>
            <button className="btn" onClick={send}>{g.sent ? "Volver a enviar" : "Enviar selección"}</button>
          </div>
        </div>
      )}
      {dlgNode}
      {toastNode}
    </>
  );
}
