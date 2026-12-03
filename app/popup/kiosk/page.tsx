import Link from "next/link";
import { cookies } from "next/headers";
import { activatePopupKioskAction, registerPopupAction } from "@/app/popup/actions";
import { PopupQr } from "@/app/popup/qr";
import { getPopupTicket, kioskAccessValid, kioskCookie, popupOrigin } from "@/lib/popup";

export const metadata = { title: "현장 대기 등록", robots: { index: false, follow: false } };

export default async function PopupKiosk({ searchParams }: { searchParams: Promise<{ message?: string; ticket?: string; access?: string }> }) {
  const { message, ticket, access } = await searchParams;
  const authorized = kioskAccessValid((await cookies()).get(kioskCookie)?.value);
  const receipt = authorized && typeof ticket === "string" ? await getPopupTicket(ticket) : null;
  const path = receipt ? "/popup/ticket/" + ticket : null;
  const link = path ? (await popupOrigin()) + path : null;
  return (
    <div className="container popup-narrow">
      <section className="panel popup-panel">
        <h1>마라톤 팝업 현장 등록</h1>
        {typeof message === "string" && <p className="notice" role="alert">{message}</p>}
        {!authorized ? (typeof access === "string" && kioskAccessValid(access) ? <form action={activatePopupKioskAction}>
          <input type="hidden" name="access" value={access} />
          <button type="submit" className="button">이 태블릿을 등록 화면으로 사용</button>
        </form> : <p>운영자가 발급한 태블릿 연결 QR을 열어 주세요.</p>) : receipt && link && path ? <>
          <p className="popup-number">{receipt.number}번</p>
          <p>휴대폰 카메라로 QR을 열면 대기 순서와 입장 안내를 확인할 수 있습니다.</p>
          <PopupQr value={link} label="개인 대기표 열기 QR" />
          <div className="popup-actions"><Link className="button" href="/popup/kiosk">다음 방문객 등록</Link><Link className="button secondary" href={path}>이 화면에서 대기표 열기</Link></div>
        </> : <form className="form-grid" action={registerPopupAction}>
          <label>방문객 휴대폰 번호<input name="phone" type="tel" inputMode="tel" placeholder="010-0000-0000" maxLength={15} required /></label>
          <label className="popup-consent"><input type="checkbox" name="consent" value="yes" required />대기 안내에 번호를 사용하는 데 방문객의 동의를 받았습니다. 대기표는 발급 후 최대 12시간 유효합니다.</label>
          <button className="button" type="submit">대기표 발급</button>
        </form>}
      </section>
    </div>
  );
}
