"use client";

import { createContext, MouseEvent, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";

type ConfirmOptions = { title: string; message: string; confirmLabel?: string; cancelLabel?: string };
type ConfirmRequest = ConfirmOptions & { resolve: (confirmed: boolean) => void };
type ConfirmFunction = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFunction | null>(null);

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm muss innerhalb des ConfirmDialogProvider verwendet werden.");
  return confirm;
}

export default function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const currentRequest = useRef<ConfirmRequest | null>(null);

  const finish = useCallback((confirmed: boolean) => {
    const active = currentRequest.current;
    currentRequest.current = null;
    setRequest(null);
    active?.resolve(confirmed);
  }, []);

  const confirm = useCallback<ConfirmFunction>((options) => new Promise(resolve => {
    currentRequest.current?.resolve(false);
    const next = { ...options, resolve };
    currentRequest.current = next;
    setRequest(next);
  }), []);

  useEffect(() => {
    if (!request) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") finish(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [finish, request]);

  function onOverlayClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) finish(false);
  }

  return <ConfirmContext.Provider value={confirm}>
    {children}
    {request && <div className="confirm-overlay" onMouseDown={onOverlayClick}>
      <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message">
        <span className="confirm-dialog-icon" aria-hidden="true">!</span>
        <h2 id="confirm-dialog-title">{request.title}</h2>
        <p id="confirm-dialog-message">{request.message}</p>
        <div className="confirm-dialog-actions">
          <button className="btn secondary" onClick={() => finish(false)}>{request.cancelLabel ?? "Abbrechen"}</button>
          <button className="btn danger" autoFocus onClick={() => finish(true)}>{request.confirmLabel ?? "Löschen"}</button>
        </div>
      </section>
    </div>}
  </ConfirmContext.Provider>;
}
