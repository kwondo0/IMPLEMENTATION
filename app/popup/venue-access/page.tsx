import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { VenueCartConnection } from "@/app/popup/venue-access/cart-connection";
import { issueVenueCartAccess } from "@/lib/venue-cart-access";
import { VenueAdmission } from "@/app/popup/venue-access/admission";
import { getPopupAccountAccess } from "@/lib/popup-access";
import { getPopupTicket } from "@/lib/popup";
import { isPopupVenueOrigin, popupVenueOrigin } from "@/lib/popup-venue";

export const metadata = { title: "현장 시뮬레이터 입장 확인", robots: { index: false, follow: false } };

export default async function VenueAccessPage({ searchParams }: {
  searchParams: Promise<{ ticket?: string; challenge?: string; shop?: string; venue?: string; cart?: string }>;
}) {
  const { ticket: token, challenge, shop, cart, venue = popupVenueOrigin } = await searchParams;
  const ticket = typeof token === "string" ? await getPopupTicket(token) : null;
  const ready = ticket && (ticket.status === "admitted" || ticket.status === "transferred");
  const session = ready ? await auth() : null;
  const access = ready ? await getPopupAccountAccess(session?.user?.id, undefined, ticket.id) : null;

  if (access && shop === "1") redirect("/category/popup");

  const connection = access && session?.user?.id && isPopupVenueOrigin(venue)
    && typeof challenge === "string" && /^[0-9a-f-]{36}$/.test(challenge)
    ? { challenge, origin: venue } : null;
  const cartAccess = cart === "1" && connection && session?.user?.id && ticket && access
    ? issueVenueCartAccess(session.user.id, ticket.id, connection.origin, access.expiresAt) : null;

  return <div className="container popup-narrow">
    <section className="panel popup-panel">
      <h1>현장 시뮬레이터 입장 확인</h1>
      {connection && cartAccess ? <>
          <p>3D 매장에서 담은 상품은 현재 쇼핑몰 계정의 장바구니에 저장됩니다.</p>
          <VenueCartConnection {...connection} {...cartAccess} />
        </>
        : connection && access
          ? <>
            <p role="status">입장이 확인됐습니다. 시뮬레이터에서 쇼핑 구역으로 이동하세요.</p>
            <VenueAdmission {...connection} expiresAt={access.expiresAt.getTime()} />
          </>
        : ready
          ? <>
            <p>쇼핑몰에서 로그인한 뒤 이 대기표를 계정에 연결하세요. 연결을 마치면 시뮬레이터로 돌아와 쇼핑몰 계정 연결을 다시 눌러 주세요.</p>
            <Link className="button" href={"/popup/ticket/" + token}>개인 대기표 열기</Link>
          </>
          : <p role="status">아직 입장이 승인되지 않았거나 이용이 종료된 대기표입니다.</p>}
    </section>
  </div>;
}
