import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { PopupRefresh } from "@/app/popup/refresh";
import { PopupShop } from "@/app/popup/shop";
import { marathonProducts } from "@/lib/marathon-products";
import { getPopupTicket, popupCookie } from "@/lib/popup";
import { getFeaturedProducts } from "@/lib/products";

export const metadata = { title: "선하트 가상 팝업" };

const shelf = {
  "race-shirt": "wear", "running-cap": "wear", "crew-socks": "wear", headband: "wear",
  "soft-flask": "gear", "waist-belt": "gear", "sport-towel": "gear", "bib-clips": "gear", "sport-glasses": "gear",
  "finisher-medal": "finish", "gear-bag": "finish", "sticker-set": "finish",
} as const;

export default async function PopupPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const token = (await cookies()).get(popupCookie)?.value;
  const [{ message }, session, ticket, products] = await Promise.all([
    searchParams, auth(), token ? getPopupTicket(token) : null, getFeaturedProducts("popup"),
  ]);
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
            {ticket && token && <Link className="button secondary" href={"/popup/ticket/" + token}>대기표 {ticket.number}번</Link>}
            {session?.user?.role === "admin" && <Link className="button secondary" href="/popup/staff">팝업 운영</Link>}
          </div>
        </div>
        <Image src="/store/marathon/mascot.webp" alt="" width={170} height={170} />
      </header>
      {typeof message === "string" && <p className="notice" role="status">{message}</p>}
      {ticket && (ticket.status === "waiting" || ticket.status === "called") && <PopupRefresh />}
      <PopupShop key={ticket?.number ?? "preview"} products={mapProducts} ticketNumber={ticket?.number} pass={ticket?.status} signedIn={Boolean(session?.user)}
        ticketPath={ticket && token ? "/popup/ticket/" + token : null} />
    </div>
  );
}
