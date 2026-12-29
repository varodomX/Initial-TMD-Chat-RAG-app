"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

export type RequestPhase = "idle" | "sending" | "uploading" | "searching" | "answering" | "error";

export function ConnectionStatus({ phase }: { phase: RequestPhase }) {
  const [connection, setConnection] = useState<"checking" | "online" | "offline">("checking");

  useEffect(() => {
    let disposed = false;
    let controller: AbortController | undefined;
    async function check() {
      controller?.abort();
      const pending = new AbortController();
      controller = pending;
      const timeout = setTimeout(() => pending.abort(), 5000);
      try {
        if (!navigator.onLine) throw new Error("offline");
        const response = await fetch("/api/health", { cache: "no-store", signal: pending.signal });
        const data = await response.json();
        if (!response.ok || data.ok !== true) throw new Error("unavailable");
        if (!disposed && controller === pending) setConnection("online");
      } catch {
        if (!disposed && controller === pending) setConnection("offline");
      } finally { clearTimeout(timeout); }
    }
    function offline() { controller?.abort(); setConnection("offline"); }
    function visible() { if (document.visibilityState === "visible") void check(); }
    void check();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void check(); }, 30000);
    window.addEventListener("online", check);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    return () => {
      disposed = true;
      clearInterval(timer);
      controller?.abort();
      window.removeEventListener("online", check);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  const busy = phase === "uploading" || phase === "sending" || phase === "searching" || phase === "answering";
  const status = connection === "offline" ? "offline" : phase === "error" ? "error" : busy ? "busy" : connection;
  const label = status === "offline" ? "เชื่อมต่อไม่ได้"
    : status === "error" ? "ตอบไม่สำเร็จ"
    : phase === "sending" ? "กำลังส่งคำถาม"
    : phase === "uploading" ? "กำลังแนบภาพ"
    : phase === "searching" ? "กำลังค้นข้อมูล"
    : phase === "answering" ? "กำลังตอบ"
    : connection === "checking" ? "กำลังเชื่อมต่อ" : "online";

  return <span className={`assistant-badge connection-${status}`} role="status" title={status === "online" ? "เชื่อมต่อเซิร์ฟเวอร์แล้ว" : label}>
    {status === "busy" || status === "checking" ? <Loader2 className="animate-spin" size={13} aria-hidden="true" /> : <span className="online-dot" aria-hidden="true" />}
    <span className="online-name">น้องแก่นฟ้า</span> {label}
  </span>;
}
