"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export function Header({ right, home = "/" }: { right?: ReactNode; home?: string }) {
  return (
    <header className="top">
      <Link href={home} className="mark">
        Carlos Casillas<small>Fotografía</small>
      </Link>
      <nav className="nav">{right}</nav>
    </header>
  );
}

type AskOpts = { yes?: string; danger?: boolean; input?: "text" | "textarea"; label?: string; value?: string; readOnly?: boolean; noCancel?: boolean };
type AskState = AskOpts & { msg: string; resolve: (v: string | null) => void };

/** Diálogo propio (confirmar / pedir texto). Devuelve el texto, "" al aceptar sin campo, o null al cancelar. */
export function useDialog() {
  const [st, setSt] = useState<AskState | null>(null);
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const ask = useCallback((msg: string, opts: AskOpts = {}) => new Promise<string | null>((resolve) => setSt({ ...opts, msg, resolve })), []);
  const close = (v: string | null) => {
    st?.resolve(v);
    setSt(null);
  };
  useEffect(() => {
    if (st) setTimeout(() => (ref.current || document.getElementById("dlgYes"))?.focus(), 20);
  }, [st]);
  const node = st ? (
    <div className="dlg" role="dialog" aria-modal="true" onKeyDown={(e) => e.key === "Escape" && close(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          close(st.input ? ref.current?.value ?? "" : "");
        }}
      >
        <p style={{ whiteSpace: "pre-line" }}>{st.msg}</p>
        {st.input && (
          <>
            {st.label && <label htmlFor="dlgIn">{st.label}</label>}
            {st.input === "textarea" ? (
              <textarea id="dlgIn" ref={ref} defaultValue={st.value} readOnly={st.readOnly} />
            ) : (
              <input id="dlgIn" type="text" ref={ref} defaultValue={st.value} readOnly={st.readOnly} />
            )}
          </>
        )}
        <div className="row end">
          {!st.noCancel && (
            <button type="button" className="btn sec" onClick={() => close(null)}>
              Cancelar
            </button>
          )}
          <button id="dlgYes" className={"btn" + (st.danger ? " danger" : "")}>{st.yes || "Aceptar"}</button>
        </div>
      </form>
    </div>
  ) : null;
  return { ask, node };
}

export function useToast() {
  const [msg, setMsg] = useState("");
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(""), 2800);
  }, []);
  const node = (
    <div className={"toast" + (msg ? " show" : "")} role="status">
      {msg}
    </div>
  );
  return { toast, node };
}

export async function copyText(text: string, toast: (m: string) => void, ask: ReturnType<typeof useDialog>["ask"], ok = "Copiado") {
  try {
    await navigator.clipboard.writeText(text);
    toast(ok);
  } catch {
    await ask("Copia este texto:", { input: "textarea", value: text, readOnly: true, yes: "Listo", noCancel: true });
  }
}
