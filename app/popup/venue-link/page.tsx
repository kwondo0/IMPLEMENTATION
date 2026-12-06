import { auth } from "@/auth";
import { getPopupTicket } from "@/lib/popup";
import { isPopupVenueOrigin } from "@/lib/popup-venue";
import { LinkAccount } from "./link-account";

export const metadata = {
  title: "대기표 계정 연결",
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};

export default async function VenueLink({
  searchParams,
}: {
  searchParams: Promise<{
    ticket?: string;
    venue?: string;
    challenge?: string;
  }>;
}) {
  const { ticket, venue, challenge } = await searchParams;
  const valid =
    typeof ticket === "string" &&
    typeof venue === "string" &&
    isPopupVenueOrigin(venue) &&
    typeof challenge === "string" &&
    /^[0-9a-f-]{36}$/.test(challenge) &&
    (await getPopupTicket(ticket));
  const session = valid ? await auth() : null;
  return (
    <section className="container popup-narrow">
      <div className="panel popup-panel">
        <h1>대기표 계정 연결</h1>
        {valid &&
        ["waiting", "called", "admitted", "transferred"].includes(
          valid.status,
        ) ? (
          <>
            <p>
              대기번호 {valid.number}번 · 입장 후 이 계정의 장바구니에 상품을
              담습니다.
            </p>
            {session?.user?.role === "admin" ? (
              <p>
                관리자 계정이 사용 중입니다. 고객 휴대폰이나 별도 브라우저
                프로필에서 시뮬레이터를 열고 일반 계정으로 연결하세요.
              </p>
            ) : (
              <LinkAccount
                ticket={ticket!}
                origin={venue!}
                challenge={challenge!}
                customer={
                  session?.user?.role === "user" ? session.user.email : null
                }
              />
            )}
          </>
        ) : (
          <p>대기표가 만료되었거나 연결할 수 없습니다.</p>
        )}
      </div>
    </section>
  );
}
