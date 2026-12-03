import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { claimPopupAction } from "@/app/popup/actions";
import { PopupShop } from "@/app/popup/shop";
import { marathonProducts } from "@/lib/marathon-products";
import { getPopupTicket, popupCookie, popupToken } from "@/lib/popup";
import { getPopupViewer } from "@/lib/popup-access";
import { getFeaturedProducts } from "@/lib/products";

export const metadata = { title: "선하트 가상 팝업" };

const shelf = {
  "race-shirt": "wear", "running-cap": "wear", "crew-socks": "wear", headband: "wear",
  "soft-flask": "gear", "waist-belt": "gear", "sport-towel": "gear", "bib-clips": "gear", "sport-glasses": "gear",
  "finisher-medal": "finish", "gear-bag": "finish", "sticker-set": "finish",
} as const;

export default async function PopupPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const token = (await cookies()).get(popupCookie)?.value;
  const [{ message }, { session, access }] = await Promise.all([searchParams, getPopupViewer()]);
  if (!access) {
    const ticket = token ? await getPopupTicket(token) : null;
    if (!ticket || (ticket.status !== "admitted" && ticket.status !== "transferred")) notFound();
    return (
      <div className="container popup-narrow">
        <section className="panel popup-panel">
          <h1>팝업 입장 확인</h1>
          <p>{ticket.number}번 입장권을 쇼핑몰 계정에 연결하면 팝업 메뉴를 열 수 있습니다.</p>
          {typeof message === "string" && <p className="notice" role="status">{message}</p>}
          {session?.user ? <form action={claimPopupAction}>
            <button className="button" type="submit">이 계정으로 팝업 입장</button>
          </form> : <Link className="button" href="/login?destination=popup">로그인하고 입장</Link>}
        </section>
      </div>
    );
  }
  const products = await getFeaturedProducts("popup");
  const ticketPath = "/popup/ticket/" + popupToken(String(access._id));
  const mapProducts = products.map((product) => {
    const slug = marathonProducts.find((item) => item.id === product.id)?.image.split("/").at(-1)?.split(".")[0];
    return { ...product, zone: shelf[slug as keyof typeof shelf] ?? "gear" };
  });
  return (
    <div className="container popup-page">
      <header className="popup-hero">
        <div>
          <h1>선하트 가상 팝업</h1>
          <p>가상 매대에서 마라톤 굿즈를 고르고 SecureCommerce에서 주문하세요.</p>
          <div className="popup-actions">
            <Link className="button secondary" href="/category/popup">상품 목록</Link>
            <Link className="button secondary" href={ticketPath}>대기표 {access.number}번</Link>
            {session?.user?.role === "admin" && <Link className="button secondary" href="/popup/staff">팝업 운영</Link>}
          </div>
        </div>
        <Image src="/store/marathon/mascot.webp" alt="" width={170} height={170} />
      </header>
      {typeof message === "string" && <p className="notice" role="status">{message}</p>}
      <PopupShop key={access.number} products={mapProducts} ticketNumber={access.number}
        transferred={access.status === "transferred"} ticketPath={ticketPath} />
    </div>
  );
}
