import Link from "next/link";
import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/mongodb";
import { getPopupAccountClosure } from "@/lib/popup-access";
import { parsePopupQueuePage, popupToken } from "@/lib/popup";
import { PopupTicket, popupDisplayNumber } from "@/models/PopupTicket";
import { revokePopupAccessAction } from "@/app/popup/actions";

const size = 40;
export const metadata = { title: "팝업 접근 권한", robots: { index: false, follow: false } };

function pageLink(page: number) {
  return "/popup/staff/access" + (page > 1 ? "?page=" + page : "");
}

export default async function PopupAccessManagement({ searchParams }: {
  searchParams: Promise<{ page?: string; message?: string }>;
}) {
  await requireAdmin();
  await connectDB();
  const { page: requested, message } = await searchParams;
  const filter = { status: { $in: ["admitted", "transferred"] }, expiresAt: { $gt: new Date() } };
  const count = await PopupTicket.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.min(parsePopupQueuePage(requested), pages);
  const tickets = await PopupTicket.find(filter).sort({ number: -1 }).skip((page - 1) * size).limit(size).lean();
  const rows = await Promise.all(tickets.map(async (ticket) => {
    const owner = ticket.admittedUserId ?? ticket.transferredBy;
    return { ticket, owner, closed: owner ? await getPopupAccountClosure(owner) : null };
  }));
  return <div className="container popup-console">
    <header className="section-head">
      <div><h1>팝업 접근 권한 관리</h1><p>입장이 승인된 링크와 연결 계정의 접근을 종료할 수 있습니다.</p></div>
      <Link className="button secondary" href="/popup/staff">대기 운영</Link>
    </header>
    {typeof message === "string" && <p className="notice" role="status">{message}</p>}
    <section className="panel popup-panel">
      <h2>승인된 입장권</h2>
      {rows.length === 0 && <p>현재 접근 가능한 입장권이 없습니다.</p>}
      {rows.map(({ ticket, owner, closed }) => (
        <article className="popup-queue-item" key={String(ticket._id)}>
          <strong>{popupDisplayNumber(ticket)}번 · 010-****-{ticket.phone.slice(-4)}</strong>
          <p>{closed === "purchased" ? "구매 완료" : closed === "revoked" ? "접근 종료" : owner ? "계정 연결됨" : "링크 발급 · 계정 연결 대기"}</p>
          <div className="popup-actions">
            <Link className="button secondary" href={"/popup/ticket/" + popupToken(String(ticket._id))}>개인 대기표</Link>
            {!closed && <form action={revokePopupAccessAction}>
              <input type="hidden" name="ticketId" value={String(ticket._id)} />
              <input type="hidden" name="page" value={page} />
              <button className="button danger" type="submit">접근 권한 회수</button>
            </form>}
          </div>
        </article>
      ))}
      {pages > 1 && <nav className="popup-actions" aria-label="입장권 페이지">
        {page > 1 && <Link href={pageLink(page - 1)}>이전</Link>}<span>{page} / {pages}</span>
        {page < pages && <Link href={pageLink(page + 1)}>다음</Link>}
      </nav>}
    </section>
  </div>;
}
