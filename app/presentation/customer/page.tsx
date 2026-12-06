import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PopupQr } from "@/app/popup/qr";
import { popupOrigin } from "@/lib/popup";
import { getPopupAccountAccess } from "@/lib/popup-access";

export default async function CustomerPresentation({ searchParams }: {
  searchParams: Promise<{ view?: string }>;
}) {
  const popup = (await searchParams).view === "popup";
  const session = await auth();
  if (session?.user?.role !== "admin") {
    if (!popup) redirect(session?.user ? "/" : "/login");
    if (await getPopupAccountAccess(session?.user?.id)) redirect("/popup");
    return (
      <div className="container popup-narrow"><section className="panel">
        <h1>고객 팝업 입장</h1>
        <p>현장 등록 후 문자로 받은 개인 대기표를 여세요. 운영자가 입장을 승인하면 대기표에서 일반 계정으로 팝업에 입장할 수 있습니다.</p>
        <form action="/presentation/customer" method="get">
          <input type="hidden" name="view" value="popup" />
          <button type="submit" className="button">입장 상태 다시 확인</button>
        </form>
      </section></div>
    );
  }

  const url = (await popupOrigin()) + (popup ? "/presentation/customer?view=popup" : "/presentation/customer");
  return (
    <div className="container popup-narrow"><section className="panel">
      <h1>{popup ? "고객 팝업" : "일반 계정 쇼핑몰"}</h1>
      <p>이 브라우저는 관리자로 로그인되어 있습니다. 고객 휴대폰으로 QR을 스캔하거나 별도 브라우저 프로필에서 아래 주소를 열면 됩니다.</p>
      <PopupQr value={url} label="고객 기기에서 열기" />
      <p style={{ overflowWrap: "anywhere" }}>{url}</p>
    </section></div>
  );
}
