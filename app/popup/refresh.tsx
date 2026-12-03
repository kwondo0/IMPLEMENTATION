"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function PopupRefresh({ every = 4_000, expiresAt }: { every?: number; expiresAt?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (!document.hidden && (expiresAt === undefined || Date.now() >= expiresAt)) router.refresh(); };
    const timer = expiresAt === undefined
      ? window.setInterval(refresh, every)
      : window.setTimeout(refresh, Math.max(expiresAt - Date.now(), 0) + 100);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, every, expiresAt]);
  return null;
}
