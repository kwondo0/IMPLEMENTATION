"use client";

import { useEffect, useState } from "react";

export function VenueCartConnection({ origin, challenge, token, expiresAt }: {
  origin: string; challenge: string; token: string; expiresAt: number;
}) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    const acknowledge = (event: MessageEvent) => {
      if (event.origin === origin && event.source === window.opener
        && event.data?.type === "sunheart:cart-connected" && event.data.challenge === challenge) {
        window.close();
      }
    };
    window.addEventListener("message", acknowledge);
    return () => window.removeEventListener("message", acknowledge);
  }, [origin, challenge]);

  return <>
    <button className="button" type="button" onClick={() => {
      if (!window.opener) {
        setMessage("시뮬레이터에서 쇼핑몰 계정 연결을 다시 눌러 주세요.");
        return;
      }
      window.opener.postMessage({ type: "sunheart:cart-access", challenge, token, expiresAt }, origin);
      setMessage("연결 요청을 보냈습니다. 시뮬레이터에서 장바구니를 확인하세요.");
    }}>이 계정의 장바구니 연결</button>
    {message && <p role="status">{message}</p>}
  </>;
}
