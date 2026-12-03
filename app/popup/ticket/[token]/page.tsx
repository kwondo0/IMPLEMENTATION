import Link from "next/link";
import { notFound } from "next/navigation";
import { enterPopupAction } from "@/app/popup/actions";
import { PopupQr } from "@/app/popup/qr";
import { PopupRefresh } from "@/app/popup/refresh";
import { admissionCode, getPopupTicket, popupOrigin, popupToken } from "@/lib/popup";

export const metadata = { title: "마라톤 팝업 대기표", robots: { index: false, follow: false } };

const label = {
  waiting: "입장 대기 중",
  called: "지금 입장해 주세요",
  admitted: "입장이 확인되었습니다",
  transferred: "가상 매장 상품을 장바구니에 담았습니다",
  missed: "입장 호출 시간이 지났습니다",
};

export default async function TicketPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ticket = await getPopupTicket(token);
  if (!ticket) notFound();
  return (
    <div className="container popup-narrow">
      <section className="panel popup-panel">
        {["waiting", "called"].includes(ticket.status) && <PopupRefresh />}
        <h1>마라톤 팝업 대기표</h1>
        <p className="popup-number">{ticket.number}번</p>
        <p className="popup-status" role="status">{label[ticket.status]}</p>
        {ticket.status === "waiting" && <p>앞에 {ticket.ahead}팀이 있습니다. 호출되면 이 화면이 자동으로 갱신됩니다.</p>}
        {ticket.status === "called" && <>
          <p>운영자에게 QR 또는 6자리 입장 코드를 보여주세요. 호출 후 3분 동안 사용할 수 있습니다.</p>
          <PopupQr value={(await popupOrigin()) + "/popup/staff?scan=" + popupToken(ticket.id, "admit")} label="운영자용 일회용 입장 QR" />
          <p className="popup-code">{admissionCode(ticket.id)}</p>
        </>}
        {ticket.status === "missed" && <p>현장 등록 태블릿에서 새 대기표를 발급받으세요.</p>}
        {ticket.status === "transferred"
          ? <Link className="button" href="/cart">장바구니 보기</Link>
          : ticket.status === "admitted" && <form action={enterPopupAction}>
            <input type="hidden" name="ticket" value={token} />
            <button className="button" type="submit">팝업 쇼핑 시작</button>
          </form>}
      </section>
    </div>
  );
}
