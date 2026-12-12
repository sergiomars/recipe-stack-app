"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";

export default function FormDialog({ eyebrow, title, onClose, returnFocusRef, busy = false, children }: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  busy?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = returnFocusRef.current;
    if (dialog) {
      // Don't bring up the mobile keyboard before the user taps a field.
      const firstInput = window.matchMedia("(hover: hover) and (pointer: fine)").matches
        ? dialog.querySelector("input")
        : null;
      (firstInput ?? dialog).focus({ preventScroll: true });
    }
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [returnFocusRef]);

  return <div className="calendar-dialog-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section ref={dialogRef} tabIndex={-1} className="calendar-event-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}
      onKeyDown={event => {
        if (event.key === "Escape" && !busy) { event.preventDefault(); onClose(); }
        if (event.key !== "Tab") return;
        const fields = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")];
        const first = fields[0];
        const last = fields.at(-1);
        const focused = document.activeElement;
        if (event.shiftKey && (focused === first || focused === event.currentTarget)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && focused === last) {
          event.preventDefault();
          first?.focus();
        }
      }}>
      <div className="calendar-dialog-heading"><div><span className="eyebrow">{eyebrow}</span><h2 id={titleId}>{title}</h2></div><button className="icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Schliessen">×</button></div>
      {children}
    </section>
  </div>;
}
