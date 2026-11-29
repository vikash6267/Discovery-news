"use client";
import { useEffect, useRef } from "react";

/** Hidden anti-spam fields: a honeypot people never see + the time the form was opened. Include inside every public <form>. */
export function useFormStart() {
  const started = useRef(0);
  useEffect(() => {
    started.current = Date.now();
  }, []);
  return started;
}

export function Honeypot() {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
      <label>
        Website (leave empty)
        <input type="text" name="hp_field" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
