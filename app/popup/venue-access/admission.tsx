"use client";

import { useEffect } from "react";
import { popupVenueOrigin } from "@/lib/popup-venue";

export function VenueAdmission({ challenge, expiresAt }: { challenge: string; expiresAt: number }) {
  useEffect(() => {
    window.opener?.postMessage({ type: "sunheart:admitted", challenge, expiresAt }, popupVenueOrigin);
  }, [challenge, expiresAt]);

  return <button type="button" className="button" onClick={() => window.close()}>시뮬레이터로 돌아가기</button>;
}
