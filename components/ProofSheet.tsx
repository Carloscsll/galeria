"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Photo, Pick, PickState } from "@/lib/types";
import { tally } from "@/lib/client";

type Filter = "all" | "in" | "out" | "r";

const Check = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
const Cross = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
);
const Trash = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
);

export function Progress({ photos, picks, limit }: { photos: Photo[]; picks: Record<string, Pick>; limit: number }) {
  const t = tally(photos, picks);
  const pct = (n: number) => (t.t ? (n / t.t) * 100 : 0) + "%";
  return (
    <div className="prog">
      <div className="counts">
        <strong>{t.i}</strong> elegidas · <strong>{t.o}</strong> descartadas · {t.r} por revisar
        {limit > 0 && (
          <> · <strong>{t.i}</strong> de {limit} incluidas{t.i > limit && ` (${t.i - limit} extra)`}</>
        )}
      </div>
      <div className="bar"><i style={{ width: pct(t.i) }} /><b style={{ width: pct(t.o) }} /></div>
    </div>
  );
}

type Props = {
  photos: Photo[];
  picks: Record<string, Pick>;
  admin?: boolean;
  onPick?: (pid: string, s: PickState) => void;
  onNote?: (pid: string, note: string) => void;
  onDelete?: (p: Photo) => void;
  onBulkDelete?: (ids: string[]) => Promise<boolean>;
  empty: string;
};

export function ProofSheet({ photos, picks, admin, onPick, onNote, onDelete, onBulkDelete, empty }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [lb, setLb] = useState(-1);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const lastIdx = useRef(-1);
  const t = tally(photos, picks);
  const num = useMemo(() => new Map(photos.map((p, i) => [p.id, i + 1])), [photos]);
  const list = filter === "all" ? photos : photos.filter((p) => (picks[p.id]?.s || "r") === filter);
  const state = (pid: string) => picks[pid]?.s || "";
  const toggle = (pid: string, s: "in" | "out") => onPick?.(pid, state(pid) === s ? "" : s);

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

  const F: [Filter, string, number][] = [["all", "Todas", t.t], ["in", "Elegidas", t.i], ["out", "Descartadas", t.o], ["r", "Sin revisar", t.r]];

  return (
    <>
      <div className="filters" role="toolbar" aria-label="Filtrar fotos">
        {F.map(([k, l, n]) => (
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l} {n}</button>
        ))}
      </div>
      {onBulkDelete && photos.length > 0 && (
        <div className="selbar" role="toolbar" aria-label="Selección de fotos">
          {!selecting ? (
            <button className="btn ghost" onClick={() => setSelecting(true)}>Seleccionar para borrar</button>
          ) : (
            <>
              <span className="counts"><strong>{sel.size}</strong> seleccionadas</span>
              <button className="btn ghost" onClick={() => setSel(allVisibleSelected ? new Set([...sel].filter((id) => !list.some((p) => p.id === id))) : new Set([...sel, ...list.map((p) => p.id)]))}>
                {allVisibleSelected ? "Quitar las de este filtro" : `Seleccionar las ${list.length} de este filtro`}
              </button>
              {sel.size > 0 && <button className="btn ghost" onClick={() => setSel(new Set())}>Quitar selección</button>}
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
                {`Borrar ${sel.size} ${sel.size === 1 ? "foto" : "fotos"}`}
              </button>
              <button className="btn ghost" onClick={exitSelect}>Listo</button>
              <span className="hint">Toca las fotos para marcarlas. En computadora, Mayús + clic marca un rango.</span>
            </>
          )}
        </div>
      )}
      {list.length ? (
        <div className="sheet">
          {list.map((p, idx) => {
            const k = state(p.id), n = num.get(p.id), note = picks[p.id]?.note;
            return (
              <figure key={p.id} className={"ph " + k + (selecting ? " selecting" : "") + (sel.has(p.id) ? " sel" : "")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.th}
                  alt={`Foto ${n}`}
                  loading="lazy"
                  width={p.w || undefined}
                  height={p.h || undefined}
                  onClick={(e) => (selecting ? pickSel(idx, e.shiftKey) : setLb(idx))}
                  aria-pressed={selecting ? sel.has(p.id) : undefined}
                />
                {selecting && <span className="selmark" aria-hidden="true">{sel.has(p.id) && <Check />}</span>}
                <span className="no">{n}{admin && " · " + p.name}</span>
                {note && <span className="nt" title={note}>✎ {note}</span>}
                <div className="acts" hidden={selecting}>
                  {onPick ? (
                    <>
                      <button className={"ic k" + (k === "in" ? " on" : "")} aria-pressed={k === "in"} aria-label={`Elegir foto ${n}`} onClick={() => toggle(p.id, "in")}><Check /></button>
                      <button className={"ic x" + (k === "out" ? " on" : "")} aria-pressed={k === "out"} aria-label={`Descartar foto ${n}`} onClick={() => toggle(p.id, "out")}><Cross /></button>
                    </>
                  ) : k ? (
                    <span className={"ic on " + (k === "in" ? "k" : "x")} aria-label={k === "in" ? "Elegida" : "Descartada"}>{k === "in" ? <Check /> : <Cross />}</span>
                  ) : null}
                </div>
                {onDelete && !selecting && <button className="ic del" aria-label={`Borrar foto ${n}`} onClick={() => onDelete(p)}><Trash /></button>}
              </figure>
            );
          })}
        </div>
      ) : (
        <div className="empty">{photos.length ? "No hay fotos en este filtro." : empty}</div>
      )}
      {lb >= 0 && list.length > 0 && (
        <Lightbox
          list={list}
          index={Math.min(lb, list.length - 1)}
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
  admin?: boolean; onToggle?: (pid: string, s: "in" | "out") => void; onNote?: (pid: string, note: string) => void;
}) {
  const p = list[index];
  const k = picks[p.id]?.s || "";
  const noteRef = useRef<HTMLInputElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const saveNote = () => {
    const v = noteRef.current?.value.trim() ?? "";
    if (onNote && v !== (picks[p.id]?.note || "")) onNote(p.id, v);
  };
  const move = (d: number) => { saveNote(); setIndex((index + d + list.length) % list.length); };
  const close = () => { saveNote(); setIndex(-1); };

  useEffect(() => {
    if (noteRef.current) noteRef.current.value = picks[p.id]?.note || "";
    const nx = list[(index + 1) % list.length];
    if (nx) new Image().src = nx.full;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(".dlg")) return;
      if (e.target === noteRef.current) {
        if (e.key === "Enter" || e.key === "Escape") noteRef.current?.blur();
        return;
      }
      if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "Escape") close();
      else if (onToggle && (e.key === "e" || e.key === "E")) onToggle(p.id, "in");
      else if (onToggle && (e.key === "d" || e.key === "D")) onToggle(p.id, "out");
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  });

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label="Vista de foto">
      <header>
        <span className="meta">Foto {num.get(p.id)} · {index + 1} de {list.length}{admin && " · " + p.name}<span className="swipe"> · desliza para ver más</span></span>
        <button className="btn ghost" onClick={close}>Cerrar ✕</button>
      </header>
      <div
        className="stage"
        onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
        onTouchEnd={(e) => {
          const s0 = touch.current, t = e.changedTouches[0];
          touch.current = null;
          if (!s0 || e.touches.length) return;
          const dx = t.clientX - s0.x, dy = t.clientY - s0.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
        }}
      >
        <button className="nav p" aria-label="Anterior" onClick={() => move(-1)}>‹</button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.full} alt={`Foto ${num.get(p.id)}`} />
        <button className="nav n" aria-label="Siguiente" onClick={() => move(1)}>›</button>
      </div>
      <footer>
        {onToggle ? (
          <div className="row">
            <button className={"btn k" + (k === "in" ? " on" : " ghost")} onClick={() => onToggle(p.id, "in")}>✓ Elegir <span className="meta kbd">(E)</span></button>
            <button className={"btn x ghost" + (k === "out" ? " on" : "")} onClick={() => onToggle(p.id, "out")}>✕ Descartar <span className="meta kbd">(D)</span></button>
          </div>
        ) : (
          <span className="meta">{k === "in" ? "✓ Elegida por el cliente" : k === "out" ? "✕ Descartada por el cliente" : "Sin revisar"}</span>
        )}
        {onNote ? (
          <input ref={noteRef} type="text" placeholder="Nota para el fotógrafo (ej. recortar, blanco y negro…)" aria-label="Nota" onBlur={saveNote} />
        ) : (
          picks[p.id]?.note && <span className="meta">✎ {picks[p.id].note}</span>
        )}
      </footer>
    </div>
  );
}
