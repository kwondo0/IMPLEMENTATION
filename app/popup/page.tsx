import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { claimPopupAction, keepCurrentPopupAccess } from "@/app/popup/actions";
import { getPopupTicket, popupCookie } from "@/lib/popup";
import { getPopupViewer } from "@/lib/popup-access";

export const metadata = { title: "팝업 입장 확인" };

export default async function PopupPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const token = (await cookies()).get(popupCookie)?.value;
  const [{ message }, { session, access }, ticket] = await Promise.all([
    searchParams, getPopupViewer(), token ? getPopupTicket(token) : null,
  ]);
  const newTicket = ticket?.status === "admitted" && !ticket.ownerId && ticket.id !== String(access?._id);
  if (!access || newTicket) {
    if (!ticket || (ticket.status !== "admitted" && ticket.status !== "transferred")) notFound();
    const belongsToAnotherAccount = Boolean(session?.user && ticket.ownerId && ticket.ownerId !== session.user.id);
    return (
      <div className="container popup-narrow">
        <section className="panel popup-panel">
          <h1>팝업 입장 확인</h1>
          <p>{ticket.number}번 입장권을 쇼핑몰 계정에 연결하면 팝업 메뉴를 열 수 있습니다.</p>
          {typeof message === "string" && <p className="notice" role="status">{message}</p>}
          {belongsToAnotherAccount ? <p className="notice" role="alert">이미 다른 계정에 연결된 입장권입니다.</p>
            : session?.user ? <form action={claimPopupAction}>
            <input type="hidden" name="ticketId" value={ticket.id} />
            <button className="button" type="submit">이 계정으로 팝업 입장</button>
          </form> : <Link className="button" href="/login?destination=popup">로그인하고 입장</Link>}
          {access && <form action={keepCurrentPopupAccess}>
            <button className="button secondary" type="submit">기존 입장권 이용</button>
          </form>}
        </section>
      </div>
    );
  }
  redirect("/category/popup");
}
