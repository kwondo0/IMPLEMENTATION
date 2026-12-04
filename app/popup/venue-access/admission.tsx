"use client";

import { useEffect } from "react";

export function VenueAdmission({ challenge, expiresAt, origin }: { challenge: string; expiresAt: number; origin: string }) {
  useEffect(() => {
    window.opener?.postMessage({ type: "sunheart:admitted", challenge, expiresAt }, origin);
  }, [challenge, expiresAt, origin]);

  return <button type="button" className="button" onClick={() => window.close()}>시뮬레이터로 돌아가기</button>;
}
