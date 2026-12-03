import Link from "next/link";
import { admitPopupAction, callPopupAction } from "@/app/popup/actions";
import { PopupRefresh } from "@/app/popup/refresh";
import { PopupQr } from "@/app/popup/qr";
import { requireAdmin } from "@/lib/authz";
import { getPopupQueue, kioskAccessToken, popupOrigin, popupToken, popupTokenId } from "@/lib/popup";

export const metadata = { title: "팝업 대기 운영", robots: { index: false, follow: false } };

export default async function PopupStaff({ searchParams }: { searchParams: Promise<{ message?: string; scan?: string }> }) {
  await requireAdmin();
  const [{ message, scan }, queue, origin] = await Promise.all([searchParams, getPopupQueue(), popupOrigin()]);
  const current = queue.find((ticket) => ticket.status === "called");
  const scanned = typeof scan === "string" ? popupTokenId(scan, "admit") : null;
  const kiosk = "/popup/kiosk?access=" + kioskAccessToken();
  return (
    <div className="container popup-console">
      <PopupRefresh every={5_000} />
      <header className="section-head">
        <div><h1>마라톤 팝업 운영</h1><p>등록 순으로 호출하고 입장을 확인합니다.</p></div>
        <Link className="button secondary" href={kiosk}>이 기기에서 현장 등록</Link>
      </header>
      {typeof message === "string" && <p className="notice" role="status">{message}</p>}
      <div className="grid">
        <section className="panel popup-panel">
          <h2>다음 방문객 호출</h2>
          <p>{current ? current.number + "번 입장 확인을 기다리고 있습니다." : "호출 중인 대기표가 없습니다."}</p>
          <form action={callPopupAction}><button className="button" type="submit" disabled={Boolean(current) || !queue.length}>다음 순번 호출</button></form>
        </section>
        <section className="panel popup-panel">
          <h2>입장 확인</h2>
          {scanned ? <form className="form-grid" action={admitPopupAction}>
            <p>{String(current?._id) === scanned ? current?.number + "번 QR을 읽었습니다." : "QR의 호출 상태를 확인합니다."}</p>
            <input type="hidden" name="scan" value={scan} />
            <button className="button" type="submit">QR 입장 처리</button>
          </form> : <form className="form-grid" action={admitPopupAction}>
            <label>방문객 입장 코드<input name="code" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required /></label>
            <button className="button" type="submit">코드 입장 처리</button>
          </form>}
        </section>
      </div>
      <details className="panel popup-panel">
        <summary>현장 등록 태블릿 연결 QR</summary>
        <p>태블릿에서 스캔하면 관리자 로그인 없이 대기 등록만 할 수 있습니다.</p>
        <PopupQr value={origin + kiosk} label="현장 등록 태블릿 연결 QR" />
      </details>
      <section className="panel popup-panel">
        <h2>대기 목록</h2>
        {queue.length ? queue.map((ticket) => {
          const link = origin + "/popup/ticket/" + popupToken(String(ticket._id));
          const status = ticket.status === "called" ? "지금 입장해 주세요." : "대기표가 발급되었습니다.";
          return <details className="popup-queue-item" key={String(ticket._id)}>
            <summary><strong>{ticket.number}번</strong> · {ticket.status === "called" ? "호출됨" : "대기 중"} · 010-****-{ticket.phone.slice(-4)}</summary>
            <label>문자로 보낼 내용<textarea readOnly rows={3} defaultValue={"[마라톤 팝업] " + ticket.number + "번 " + status + "\n" + link} /></label>
            <a className="button secondary" href={"sms:" + ticket.phone}>아이폰 메시지 앱 열기</a>
            <p className="muted">메시지 앱에서 위 내용을 붙여넣고 전송하세요.</p>
          </details>;
        }) : <p>대기 중인 방문객이 없습니다.</p>}
      </section>
    </div>
  );
}
