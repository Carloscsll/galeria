"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Photo, Pick, PickState } from "@/lib/types";
import { tally } from "@/lib/client";
import { IconCheck, IconChevron, IconComment, IconHeart, IconTrash, IconX } from "./icons";

export type Filter = "all" | "in" | "out" | "r" | "c";

export function Progress({ photos, picks, limit }: { photos: Photo[]; picks: Record<string, Pick>; limit: number }) {
  const t = tally(photos, picks);
  const pct = (n: number) => (t.t ? (n / t.t) * 100 : 0) + "%";
  return (
    <div className="prog">
      <div className="counts">
        <b>{t.i}</b>{limit > 0 && <> de {limit}</>} elegidas · <b>{t.o}</b> descartadas · {t.r} sin revisar
        {limit > 0 && t.i > limit && <> · <b>{t.i - limit}</b> adicionales</>}
      </div>
      <div className="bar"><i style={{ width: pct(t.i) }} /><s style={{ width: pct(t.o) }} /></div>
    </div>
  );
}

type Props = {
  photos: Photo[];
  picks: Record<string, Pick>;
  admin?: boolean;
  onPick?: (pid: string, s: PickState) => void;
  /** Guarda un comentario; resuelve true si se guardó. */
  onNote?: (pid: string, note: string) => Promise<boolean>;
  onDelete?: (p: Photo) => void;
  onBulkDelete?: (ids: string[]) => Promise<boolean>;
  /** Si se da, las pestañas van en una barra fija con este contenido a la derecha (vista del cliente). */
  sticky?: ReactNode;
  /** Contenido entre la barra y las fotos (avisos). */
  notice?: ReactNode;
  /** Abre la foto con este id en el visor (por ejemplo, desde la lista de comentarios). */
  openId?: string | null;
  onOpened?: () => void;
  empty: ReactNode;
};

export function ProofSheet({ photos, picks, admin, onPick, onNote, onDelete, onBulkDelete, sticky, notice, openId, onOpened, empty }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [lb, setLb] = useState(-1);
  const [lbList, setLbList] = useState<Photo[] | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const lastIdx = useRef(-1);
  const t = tally(photos, picks);
  const nComments = photos.filter((p) => picks[p.id]?.note).length;
  const num = useMemo(() => new Map(photos.map((p, i) => [p.id, i + 1])), [photos]);
  const list =
    filter === "all" ? photos :
    filter === "c" ? photos.filter((p) => picks[p.id]?.note) :
    photos.filter((p) => (picks[p.id]?.s || "r") === filter);
  const state = (pid: string) => picks[pid]?.s || "";
  const toggle = (pid: string, s: "in" | "out") => onPick?.(pid, state(pid) === s ? "" : s);

  // El visor recorre una copia fija de la lista: si eliges una foto dentro de "Sin revisar", no salta a otra.
  const openAt = (idx: number) => { setLbList(list); setLb(idx); };
  useEffect(() => {
    if (!openId) return;
    const i = photos.findIndex((p) => p.id === openId);
    if (i >= 0) { setLbList(photos); setLb(i); }
    onOpened?.();
  }, [openId, photos, onOpened]);

  // Quitar de la selección las fotos que ya no existen.
  useEffect(() => {
    setSel((cur) => {
      const ids = new Set(photos.map((p) => p.id));
      const next = new Set([...cur].filter((id) => ids.has(id)));
      return next.size === cur.size ? cur : next;
    });
  }, [photos]);

  const pickSel = (idx: number, shift: boolean) => {
    const id = list[idx].id;
    setSel((cur) => {
      const next = new Set(cur);
      if (shift && lastIdx.current >= 0 && lastIdx.current < list.length) {
        const [a, b] = [Math.min(lastIdx.current, idx), Math.max(lastIdx.current, idx)];
        for (let i = a; i <= b; i++) next.add(list[i].id);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastIdx.current = idx;
  };
  const allVisibleSelected = list.length > 0 && list.every((p) => sel.has(p.id));
  const exitSelect = () => { setSelecting(false); setSel(new Set()); lastIdx.current = -1; };

  const F: [Filter, string, number][] = [
    ["all", "Todas", t.t],
    ["in", sticky ? "Mis elegidas" : "Elegidas", t.i],
    ["out", "Descartadas", t.o],
    ["r", "Sin revisar", t.r],
  ];
  if (nComments || admin) F.push(["c", "Con comentario", nComments]);

  const tabs = (
    <div className={"tabs" + (sticky ? "" : " chips")} role="tablist" aria-label="Filtrar fotos">
      {F.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>
          {l} <span className="n">{n}</span>
        </button>
      ))}
    </div>
  );

  const lbPhotos = lbList?.filter((p) => num.has(p.id)) ?? [];

  const body = (
    <>
      {onBulkDelete && photos.length > 0 && (
        <div className="selbar" role="toolbar" aria-label="Selección de fotos">
          {!selecting ? (
            <button className="btn sec" onClick={() => setSelecting(true)}>Seleccionar fotos para borrar</button>
          ) : (
            <>
              <span className="counts"><b>{sel.size}</b> seleccionadas</span>
              <button className="btn sec" onClick={() => setSel(allVisibleSelected ? new Set([...sel].filter((id) => !list.some((p) => p.id === id))) : new Set([...sel, ...list.map((p) => p.id)]))}>
                {allVisibleSelected ? "Quitar las de esta vista" : `Seleccionar las ${list.length} de esta vista`}
              </button>
              {sel.size > 0 && <button className="btn quiet" onClick={() => setSel(new Set())}>Quitar selección</button>}
              <span className="spacer" />
              <button className="btn quiet" onClick={exitSelect}>Cancelar</button>
              <button
                className="btn danger"
                disabled={!sel.size || deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    if (await onBulkDelete([...sel])) exitSelect();
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                <IconTrash size={18} /> Borrar {sel.size || ""} {sel.size === 1 ? "foto" : "fotos"}
              </button>
              <span className="hint">Toca las fotos para marcarlas. En computadora, Mayús + clic marca un rango.</span>
            </>
          )}
        </div>
      )}
      {notice}
      {list.length ? (
        <div className="sheet">
          {list.map((p, idx) => {
            const k = state(p.id), n = num.get(p.id), note = picks[p.id]?.note;
            return (
              <figure key={p.id} className={"ph " + k + (admin ? " admin" : "") + (selecting ? " selecting" : "") + (sel.has(p.id) ? " sel" : "")} style={{ "--r": p.w && p.h ? Math.min(2.2, Math.max(0.5, p.w / p.h)) : 1.5 } as CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.th}
                  alt={`Foto ${n}`}
                  loading="lazy"
                  width={p.w || undefined}
                  height={p.h || undefined}
                  onClick={(e) => (selecting ? pickSel(idx, e.shiftKey) : openAt(idx))}
                  aria-pressed={selecting ? sel.has(p.id) : undefined}
                />
                <span className="num">{admin ? p.name : n}</span>
                {selecting ? (
                  <span className="selmark" aria-hidden="true">{sel.has(p.id) && <IconCheck size={14} />}</span>
                ) : !onPick && k ? (
                  <span className={"badge " + k} title={k === "in" ? "Elegida por el cliente" : "Descartada por el cliente"}>
                    {k === "in" ? <IconHeart size={15} filled /> : <IconX size={15} />}
                  </span>
                ) : null}
                {note && !selecting && (
                  <button className="cmt" onClick={() => openAt(idx)} title={note} aria-label={`Ver comentario de la foto ${n}`}>
                    <IconComment size={13} filled /><span>{note}</span>
                  </button>
                )}
                {onPick && !selecting && (
                  <div className="acts">
                    <button className={"ic k" + (k === "in" ? " on" : "")} aria-pressed={k === "in"} aria-label={`Elegir foto ${n}`} title="Elegir" onClick={() => toggle(p.id, "in")}>
                      <IconHeart size={19} filled={k === "in"} />
                    </button>
                    <button className={"ic x" + (k === "out" ? " on" : "")} aria-pressed={k === "out"} aria-label={`Descartar foto ${n}`} title="Descartar" onClick={() => toggle(p.id, "out")}>
                      <IconX size={18} />
                    </button>
                  </div>
                )}
                {onDelete && !selecting && !k && (
                  <button className="ic del" aria-label={`Borrar foto ${p.name}`} title="Borrar foto" onClick={() => onDelete(p)}><IconTrash size={16} /></button>
                )}
              </figure>
            );
          })}
        </div>
      ) : (
        <div className="empty">{photos.length ? <p>No hay fotos en esta vista.</p> : empty}</div>
      )}
    </>
  );

  return (
    <>
      {sticky ? (
        <>
          <div className="ctool"><div className="in">{tabs}{sticky}</div></div>
          <div className="wrap" style={{ paddingTop: 24 }}>{body}</div>
        </>
      ) : (
        <>{tabs}{body}</>
      )}
      {lb >= 0 && lbPhotos.length > 0 && (
        <Lightbox
          list={lbPhotos}
          index={Math.min(lb, lbPhotos.length - 1)}
          setIndex={setLb}
          num={num}
          picks={picks}
          admin={admin}
          onToggle={onPick ? toggle : undefined}
          onNote={onNote}
        />
      )}
    </>
  );
}

function Lightbox({ list, index, setIndex, num, picks, admin, onToggle, onNote }: {
  list: Photo[]; index: number; setIndex: (i: number) => void; num: Map<string, number>; picks: Record<string, Pick>;
  admin?: boolean; onToggle?: (pid: string, s: "in" | "out") => void; onNote?: (pid: string, note: string) => Promise<boolean>;
}) {
  const p = list[index];
  const k = picks[p.id]?.s || "";
  const saved = picks[p.id]?.note || "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const dirty = editing && draft.trim() !== saved;

  // Al cambiar de foto: cerrar el editor y precargar la siguiente.
  useEffect(() => {
    setEditing(false);
    setStatus("");
    const nx = list[(index + 1) % list.length];
    if (nx) new Image().src = nx.full;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id]);

  const openEditor = () => {
    setDraft(saved);
    setStatus("");
    setEditing(true);
    setTimeout(() => { const ta = taRef.current; if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 30);
  };

  const saveNote = async () => {
    if (!onNote) return true;
    const v = draft.trim();
    if (v === saved) { setEditing(false); return true; }
    setStatus("saving");
    const ok = await onNote(p.id, v);
    setStatus(ok ? "saved" : "error");
    if (ok) setEditing(false);
    return ok;
  };

  // Antes de moverse o cerrar, guardar lo escrito (y no perderlo si falla).
  const leave = async (then: () => void) => {
    if (dirty && !(await saveNote())) return;
    setEditing(false);
    then();
  };
  const move = (d: number) => leave(() => setIndex((index + d + list.length) % list.length));
  const close = () => leave(() => setIndex(-1));

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(".dlg")) return;
      const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
      if (typing) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveNote(); }
        else if (e.key === "Escape") { e.preventDefault(); setEditing(false); setStatus(""); }
        return;
      }
      if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "Escape") close();
      else if (onToggle && (e.key === "e" || e.key === "E")) onToggle(p.id, "in");
      else if (onToggle && (e.key === "d" || e.key === "D")) onToggle(p.id, "out");
      else if (onNote && (e.key === "c" || e.key === "C")) { e.preventDefault(); openEditor(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  });

  const n = num.get(p.id);

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={`Foto ${n}`}>
      <div className="lbtop">
        <p className="meta">
          {admin ? p.name : `Foto ${n}`} <span style={{ opacity: 0.6 }}>· {index + 1} de {list.length}</span>
        </p>
        <button className="close" onClick={close} aria-label="Cerrar visor"><IconX size={18} /> Cerrar</button>
      </div>
      <div
        className="stage"
        onTouchStart={(e) => { if (editing) return; const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
        onTouchEnd={(e) => {
          const s0 = touch.current, t = e.changedTouches[0];
          touch.current = null;
          if (!s0 || e.touches.length) return;
          const dx = t.clientX - s0.x, dy = t.clientY - s0.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
        }}
      >
        {list.length > 1 && <button className="navb p" aria-label="Foto anterior" onClick={() => move(-1)}><IconChevron dir="left" size={22} /></button>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={p.id} src={p.full} alt={`Foto ${n}`} />
        {list.length > 1 && <button className="navb n" aria-label="Foto siguiente" onClick={() => move(1)}><IconChevron size={22} /></button>}
      </div>

      {editing && onNote ? (
        <div className="cpanel">
          <form className="in" onSubmit={(e) => { e.preventDefault(); saveNote(); }}>
            <label htmlFor="cmt">Comentario sobre la foto {n}</label>
            <textarea
              id="cmt"
              ref={taRef}
              value={draft}
              maxLength={1000}
              placeholder="Por ejemplo: en blanco y negro, recortar más cerrado, quitar a la persona del fondo…"
              onChange={(e) => { setDraft(e.target.value); if (status) setStatus(""); }}
            />
            <div className="row">
              <span className="st" role="status">
                {status === "saving" ? "Guardando…" : status === "error" ? "No se pudo guardar. Revisa tu conexión e intenta de nuevo." : `${draft.length} / 1000`}
              </span>
              <span className="spacer" />
              {saved && <button type="button" className="btn sec" onClick={() => setDraft("")}>Vaciar</button>}
              <button type="button" className="btn sec" onClick={() => { setEditing(false); setStatus(""); }}>Cancelar</button>
              <button className="btn" disabled={status === "saving" || draft.trim() === saved}>Guardar</button>
            </div>
          </form>
        </div>
      ) : saved ? (
        <p className="cread"><IconComment size={13} filled /> {saved}{status === "saved" && <span className="ok"> · Guardado</span>}</p>
      ) : status === "saved" ? (
        <p className="cread ok">Comentario borrado</p>
      ) : null}

      {!editing && (
        <div className="lbbar">
          {onToggle ? (
            <>
              <button className={"lbtn k" + (k === "in" ? " on" : "")} aria-pressed={k === "in"} onClick={() => onToggle(p.id, "in")}>
                <IconHeart size={18} filled={k === "in"} /> {k === "in" ? "Elegida" : "Elegir"}
              </button>
              <button className={"lbtn x" + (k === "out" ? " on" : "")} aria-pressed={k === "out"} onClick={() => onToggle(p.id, "out")}>
                <IconX size={17} /> {k === "out" ? "Descartada" : "Descartar"}
              </button>
              {onNote && (
                <button className="lbtn" onClick={openEditor}>
                  <IconComment size={17} filled={!!saved} /> {saved ? "Editar comentario" : "Comentar"}
                </button>
              )}
            </>
          ) : (
            <span className="state">
              {k === "in" ? <><IconHeart size={16} filled /> Elegida por el cliente</> : k === "out" ? <><IconX size={16} /> Descartada por el cliente</> : "Sin revisar"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
