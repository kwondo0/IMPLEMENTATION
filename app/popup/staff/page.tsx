import Link from "next/link";
import { popupName } from "@/lib/marathon-products";
import { admitPopupAction, recordEntrySmsAction, recordWaitingSmsAction, skipPopupAction, startPopupOperatingDayAction } from "@/app/popup/actions";
import { PopupRefresh } from "@/app/popup/refresh";
import { PopupQr } from "@/app/popup/qr";
import { SmsDraft } from "@/app/popup/staff/sms-draft";
import { requireAdmin } from "@/lib/authz";
import { formatPopupWait, getPopupQueue, kioskAccessToken, parsePopupQueuePage, popupOrigin, popupStaffPath, popupToken, popupTokenId } from "@/lib/popup";

import { popupDisplayNumber } from "@/models/PopupTicket";

export const metadata = { title: "팝업 대기 운영", robots: { index: false, follow: false } };

function timeLabel(date: Date) {
  return date.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" });
}

export default async function PopupStaff({ searchParams }: { searchParams: Promise<{ message?: string; scan?: string; page?: string }> }) {
  await requireAdmin();
  const { message, scan, page: requestedPage } = await searchParams;
  const [{ waiting, admitted, skipped, pace, page, pageCount, offset, total, operationNumber, operationStartedAt }, origin] = await Promise.all([
    getPopupQueue(parsePopupQueuePage(requestedPage)), popupOrigin(),
  ]);
  const scanned = typeof scan === "string" ? popupTokenId(scan, "admit") : null;
  const kioskAccess = kioskAccessToken();
  const kiosk = "/popup/kiosk?access=" + kioskAccess;
  return (
    <div className="container popup-console">
      <PopupRefresh every={5_000} />
      <header className="section-head">
        <div><h1>{popupName} 운영</h1><p>아이폰 메시지 앱에서 직접 전송한 뒤 이 화면에 발송을 기록하세요.</p></div>
        <div className="popup-actions">
          <Link className="button secondary" href="/popup/staff/access">팝업 접근 권한 관리</Link>
          <a className="button secondary" href={kiosk} target="_blank" rel="noopener noreferrer">등록 전용 화면 열기</a>
        </div>
      </header>
      {typeof message === "string" && <p className="notice" role="status">{message}</p>}
      <details className="panel popup-panel">
        <summary>운영일 초기화</summary>
        <p>현재 {operationNumber}회차{operationStartedAt && " · " + operationStartedAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }) + " 시작"}</p>
        <p>새 운영일을 시작하면 대기번호가 1번부터 발급됩니다. 기존 대기표와 입장권은 종료되고, 미결제 팝업 주문은 취소되어 재고와 쿠폰이 복구됩니다. 구매 완료 내역과 중복 구매 제한은 유지됩니다.</p>
        <form className="popup-actions" action={startPopupOperatingDayAction}>
          <input type="hidden" name="operationNumber" value={operationNumber} />
          <label className="popup-consent">
            <input type="checkbox" name="confirm" value="yes" required />
            기존 운영을 종료하고 새 운영일을 시작합니다.
          </label>
          <button className="button danger" type="submit">새 운영일 시작</button>
        </form>
      </details>
      {scanned && <section className="panel popup-panel">
        <h2>기존 입장 QR 확인</h2>
        <form className="form-grid" action={admitPopupAction}>
          <input type="hidden" name="scan" value={scan} />
          <button className="button" type="submit">QR 입장 처리</button>
        </form>
      </section>}
      <section className="panel popup-kiosk-launch" aria-label="현장 등록 태블릿 연결">
        <details className="popup-panel">
          <summary>현장 등록 태블릿 연결 QR</summary>
          <p>다른 태블릿에서 QR을 스캔해 등록 화면을 열 수 있습니다.</p>
          <PopupQr value={origin + kiosk} label="현장 등록 태블릿 연결 QR" />
        </details>
        <form method="post" action="/popup/kiosk" target="_blank" rel="noopener">
          <input type="hidden" name="access" value={kioskAccess} />
          <button className="button" type="submit">태블릿 화면 열기</button>
        </form>
      </section>
      <section className="panel popup-panel">
        <h2>대기 목록</h2>
        <p className="muted">전체 대기 {total}팀</p>
        {waiting.length ? waiting.map((ticket, index) => {
          const id = String(ticket._id);
          const link = origin + "/popup/ticket/" + popupToken(id);
          const prefix = "[" + popupName + "] 대기번호 " + popupDisplayNumber(ticket) + "번";
          const rank = offset + index;
          const next = rank === 0;
          return <article className="popup-queue-item" key={id} aria-label={popupDisplayNumber(ticket) + "번 방문객"}>
            <div className="popup-queue-heading">
              <strong>{popupDisplayNumber(ticket)}번 · 010-****-{ticket.phone.slice(-4)}</strong>
              <span>{rank + 1}번째 · {formatPopupWait(rank, pace)}</span>
            </div>
            <div className="popup-actions">
              <form action={recordWaitingSmsAction}>
                <input type="hidden" name="ticketId" value={id} />
                <input type="hidden" name="page" value={page} />
                <button className="button secondary" type="submit" disabled={Boolean(ticket.waitingSmsAt)}>대기순번 문자 보냄</button>
              </form>
              <form action={recordEntrySmsAction}>
                <input type="hidden" name="ticketId" value={id} />
                <button className="button" type="submit" disabled={!next || !ticket.waitingSmsAt}>입장 문자 보냄</button>
              </form>
            </div>
            {ticket.waitingSmsAt && <p className="muted">대기 문자 기록 {timeLabel(ticket.waitingSmsAt)}</p>}
            <details>
              <summary>대기순번 문자 작성</summary>
              <SmsDraft phone={ticket.phone} body={prefix + "\n" + link} label="대기 안내 문구" />
            </details>
            {next && ticket.waitingSmsAt && <details>
              <summary>입장 문자 작성</summary>
              <SmsDraft phone={ticket.phone} body={prefix + ", 지금 입장해 주세요.\n" + link} label="입장 안내 문구" />
            </details>}
            {next && <details>
              <summary>방문객 미응답</summary>
              <p>현재 대기표를 종료하고 다음 방문객에게 순서를 넘깁니다.</p>
              <form action={skipPopupAction}>
                <input type="hidden" name="ticketId" value={id} />
                <button className="button secondary" type="submit">미응답 처리하고 다음 순번으로</button>
              </form>
            </details>}
          </article>;
        }) : <p>대기 중인 방문객이 없습니다.</p>}
        {pageCount > 1 && <nav className="popup-actions" aria-label="대기 목록 페이지">
          {page > 1 && <Link className="button secondary" href={popupStaffPath(page - 1)}>이전 페이지</Link>}
          <span>{page} / {pageCount}</span>
          {page < pageCount && <Link className="button secondary" href={popupStaffPath(page + 1)}>다음 페이지</Link>}
        </nav>}
      </section>
      {skipped.length > 0 && <section className="panel popup-panel">
        <h2>미응답</h2>
        <ul className="popup-admitted-list">{skipped.map((ticket) => (
          <li key={String(ticket._id)}><strong>{popupDisplayNumber(ticket)}번 · 010-****-{ticket.phone.slice(-4)}</strong>
            {ticket.skippedAt && <span>{timeLabel(ticket.skippedAt)}</span>}
          </li>
        ))}</ul>
      </section>}
      <section className="panel popup-panel">
        <h2>입장함</h2>
        {admitted.length ? <ul className="popup-admitted-list">{admitted.map((ticket) => (
          <li key={String(ticket._id)}>
            <strong>{popupDisplayNumber(ticket)}번 · 010-****-{ticket.phone.slice(-4)}</strong>
            <span>{ticket.entrySmsAt ? "입장 문자 기록 " + timeLabel(ticket.entrySmsAt) : "입장 확인됨"}</span>
          </li>
        ))}</ul> : <p>입장한 방문객이 없습니다.</p>}
      </section>
    </div>
  );
}
