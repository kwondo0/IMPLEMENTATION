"use client";
import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { connectWaitingAccount } from "./actions";

export function LinkAccount({
  ticket,
  origin,
  challenge,
  customer,
}: {
  ticket: string;
  origin: string;
  challenge: string;
  customer?: string | null;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  useEffect(() => {
    const done = (e: MessageEvent) => {
      if (
        e.origin === origin &&
        e.source === window.opener &&
        e.data?.type === "venue:linked" &&
        e.data.challenge === challenge
      )
        window.close();
    };
    window.addEventListener("message", done);
    return () => window.removeEventListener("message", done);
  }, [origin, challenge]);
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setMessage("");
        try {
          if (!window.opener) {
            setMessage("시뮬레이터에서 계정 연결 창을 다시 열어 주세요.");
            return;
          }
          if (!customer) {
            const result = await signIn("credentials", {
              email: data.get("email"),
              password: data.get("password"),
              redirect: false,
            });
            if (result?.error) {
              setMessage("이메일과 비밀번호를 확인하세요.");
              return;
            }
            router.refresh();
            setMessage("일반 고객 계정으로 연결을 확인하세요.");
            return;
          }
          const result = await connectWaitingAccount(ticket, origin);
          if ("error" in result) {
            setMessage(result.error);
            return;
          }
          window.opener.postMessage(
            {
              type: "venue:account",
              challenge,
              token: result.token,
              expiresAt: result.expiresAt,
            },
            origin,
          );
          setMessage("시뮬레이터에서 연결을 확인하는 중입니다.");
        } catch {
          setMessage("계정 연결을 다시 시도하세요.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {customer ? (
        <p>{customer}</p>
      ) : (
        <>
          <label>
            일반 계정 이메일
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label>
            비밀번호
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
        </>
      )}
      <button className="button" disabled={busy}>
        {customer ? "이 계정에 대기표 연결" : "일반 계정 로그인"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
