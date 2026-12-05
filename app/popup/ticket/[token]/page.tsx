import Link from "next/link";
import { popupName } from "@/lib/marathon-products";
import { notFound } from "next/navigation";
import { enterPopupAction } from "@/app/popup/actions";
import { PopupQr } from "@/app/popup/qr";
import { PopupRefresh } from "@/app/popup/refresh";
import { admissionCode, getPopupTicket, popupOrigin, popupToken } from "@/lib/popup";

export const metadata = { title: popupName + " 대기표", robots: { index: false, follow: false } };

const label = {
  waiting: "입장 대기 중",
  called: "지금 입장하세요",
  admitted: "지금 입장하세요",
  transferred: "팝업 쇼핑을 계속할 수 있습니다",
  missed: "입장 호출 시간이 지났습니다",
  skipped: "미응답으로 대기가 종료되었습니다",
  dayEnded: "해당 운영일이 끝났습니다",
  revoked: "팝업 접근 권한이 종료되었습니다",
  purchased: "팝업 구매를 완료했습니다",
};

export default async function TicketPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ticket = await getPopupTicket(token);
  if (!ticket) notFound();
  const ready = ticket.status === "called" || ticket.status === "admitted";
  return (
    <div className="container popup-narrow">
      <section className="panel popup-panel">
        {["waiting", "called", "admitted", "transferred"].includes(ticket.status) && <PopupRefresh />}
        <h1>{popupName} 대기표</h1>
        <p className="popup-number">{ticket.number}번</p>
        <div role="status" className={ready ? "popup-entry-ready" : undefined}>
          <p className="popup-status">{label[ticket.status]}</p>
          {ticket.status === "waiting" && <dl className="popup-wait-stats">
            <div><dt>현재 순번</dt><dd>{ticket.ahead + 1}번째</dd></div>
            <div><dt>앞 팀</dt><dd>{ticket.ahead}팀</dd></div>
            <div><dt>예상 대기</dt><dd>{ticket.estimatedWait}</dd></div>
          </dl>}
          {ticket.status === "admitted" && <p>아래 버튼으로 팝업 쇼핑을 시작하세요.</p>}
        </div>
        {ticket.status === "waiting" && <p>{ticket.ahead === 0
          ? "다음 입장 순서입니다. 운영자가 호출하면 이 화면이 자동으로 바뀝니다."
          : "최근 입장 간격을 바탕으로 예상 시간을 약 4초마다 갱신합니다."}</p>}
        {ticket.status === "called" && <>
          <p>운영자에게 QR 또는 6자리 입장 코드를 보여주세요. 호출 후 3분 동안 사용할 수 있습니다.</p>
          <PopupQr value={(await popupOrigin()) + "/popup/staff?scan=" + popupToken(ticket.id, "admit")} label="운영자용 일회용 입장 QR" />
          <p className="popup-code">{admissionCode(ticket.id)}</p>
        </>}
        {ticket.status === "dayEnded" && <p>새 운영일의 대기표는 현장 등록 태블릿에서 발급받으세요.</p>}
        {(ticket.status === "missed" || ticket.status === "skipped") && <p>현장 등록 태블릿에서 새 대기표를 발급받으세요.</p>}
        {ticket.status === "purchased" && <Link className="button secondary" href="/orders">주문 내역 보기</Link>}
        {(ticket.status === "admitted" || ticket.status === "transferred") && <form action={enterPopupAction}>
            <input type="hidden" name="ticket" value={token} />
            <button className="button" type="submit">팝업 쇼핑 시작</button>
          </form>}
      </section>
    </div>
  );
}
