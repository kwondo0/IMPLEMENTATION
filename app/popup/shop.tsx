"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import { movePopupCartAction } from "@/app/popup/actions";
import { ProductImage } from "@/app/storefront";
import { formatWon } from "@/lib/format";
import type { ProductSummary } from "@/lib/products";

const zones = [
  { id: "entrance", name: "입구", detail: "대기표와 매장 안내" },
  { id: "wear", name: "러닝 웨어", detail: "티셔츠 · 캡 · 양말" },
  { id: "gear", name: "러닝 장비", detail: "보급 · 수납 · 액세서리" },
  { id: "finish", name: "완주 굿즈", detail: "기념품 · 스티커" },
  { id: "checkout", name: "체크아웃", detail: "선택한 상품 확인" },
] as const;

type Zone = (typeof zones)[number]["id"];
const neighbors: Record<Zone, Partial<Record<string, Zone>>> = {
  entrance: { ArrowUp: "finish", ArrowRight: "checkout" },
  wear: { ArrowRight: "gear", ArrowDown: "finish" },
  gear: { ArrowLeft: "wear", ArrowDown: "checkout" },
  finish: { ArrowUp: "wear", ArrowRight: "gear", ArrowDown: "entrance" },
  checkout: { ArrowLeft: "entrance", ArrowUp: "gear" },
};
type Item = ProductSummary & { zone: "wear" | "gear" | "finish" };
const draftEvent = "securecommerce-popup-draft";
function watchDraft(update: () => void) {
  window.addEventListener(draftEvent, update);
  return () => window.removeEventListener(draftEvent, update);
}

function readDraft(snapshot: string): Record<string, number> {
  try {
    const value: unknown = JSON.parse(snapshot);
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, number> : {};
  } catch {
    return {};
  }
}

function CheckoutButton() {
  const { pending } = useFormStatus();
  return <button className="button" type="submit" disabled={pending}>{pending ? "반영 중…" : "통과하고 장바구니 담기"}</button>;
}

export function PopupShop({ products, ticketId, ticketNumber, transferred, ticketPath }: {
  products: Item[];
  ticketId: string;
  ticketNumber: number;
  transferred: boolean;
  ticketPath: string;
}) {
  const [zone, setZone] = useState<Zone>("entrance");
  const [transient, setTransient] = useState<Record<string, number> | null>(null);
  const storageKey = "securecommerce-popup-draft:" + ticketNumber;
  const snapshot = useSyncExternalStore(watchDraft, () => {
    try { return sessionStorage.getItem(storageKey) ?? "{}"; } catch { return "{}"; }
  }, () => "{}");
  const draft = transient ?? readDraft(snapshot);
  const selected = products.flatMap((product) => {
    const qty = draft[product.id];
    return Number.isInteger(qty) && qty > 0 && qty <= 10 ? [{ ...product, qty }] : [];
  });
  const visible = products.filter((item) => item.zone === zone);
  const count = selected.reduce((sum, item) => sum + item.qty, 0);
  const total = selected.reduce((sum, item) => sum + item.price * item.qty, 0);
  const current = zones.find((item) => item.id === zone);

  function changeQty(product: Item, change: number) {
    const currentQty = selected.find((item) => item.id === product.id)?.qty ?? 0;
    const nextQty = Math.min(10, Math.max(0, currentQty + change));
    const updated = { ...draft, [product.id]: nextQty };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(updated));
      setTransient(null);
      window.dispatchEvent(new Event(draftEvent));
    } catch {
      setTransient(updated);
    }
  }

  return (
    <div className="popup-shop-layout">
      <section className="popup-map" aria-label="가상 매장 지도">
        {zones.map((item) => <button type="button" key={item.id} className={"popup-zone popup-zone-" + item.id}
          aria-pressed={zone === item.id} onClick={() => setZone(item.id)} onKeyDown={(event) => {
            const next = neighbors[item.id][event.key];
            if (!next) return;
            event.preventDefault();
            setZone(next);
            event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(".popup-zone-" + next)?.focus();
          }}>
          {zone === item.id && <Image className="popup-avatar" src="/store/marathon/mascot.webp" width={52} height={52} alt="" />}
          <strong>{item.name}</strong><small>{item.detail}</small>
        </button>)}
        <p className="popup-map-tip" aria-live="polite">현재 위치 {current?.name} · 바구니 {count}개</p>
      </section>
      <section className="panel popup-shelf" aria-labelledby="popup-zone-title">
        <h2 id="popup-zone-title">{current?.name}</h2>
        {zone === "entrance" && <>
          <p>매대를 눌러 이동하고 상품을 집어 보세요. 체크아웃 구역에서 고른 상품을 쇼핑몰 장바구니로 옮길 수 있습니다.</p>
          <Link className="section-link" href={ticketPath}>대기표 보기</Link>
        </>}
        {visible.map((item) => {
          const qty = selected.find((product) => product.id === item.id)?.qty ?? 0;
          return <article className="popup-shelf-item" key={item.id}>
            <div className="popup-thumb"><ProductImage product={item} sizes="68px" decorative /></div>
            <div><Link href={"/products/" + item.id}><strong>{item.name}</strong></Link><p>{formatWon(item.price)} · {item.stock ? "재고 " + item.stock : "품절"}</p></div>
            <div className="popup-quantity">
              <button type="button" disabled={!qty} onClick={() => changeQty(item, -1)} aria-label={item.name + " 반납"}>−</button>
              <span>{qty}</span>
              <button type="button" disabled={qty >= Math.min(item.stock, 10)} onClick={() => changeQty(item, 1)} aria-label={item.name + " 집기"}>+</button>
            </div>
          </article>;
        })}
        {zone === "checkout" && <>
          {selected.length ? <ul className="popup-summary">{selected.map((item) => <li key={item.id}><span>{item.name} × {item.qty}</span><strong>{formatWon(item.price * item.qty)}</strong></li>)}</ul> : <p>가상 바구니가 비어 있습니다.</p>}
          {selected.length > 0 && <p className="popup-status">합계 {formatWon(total)}</p>}
          {transferred ? <Link className="button" href="/cart">쇼핑몰 장바구니 보기</Link>
            : selected.length > 0 && <form action={movePopupCartAction}>
                  <input type="hidden" name="ticketId" value={ticketId} />
                  {selected.map(({ id, qty }) => <input key={id} type="hidden" name={id} value={qty} />)}
                  <CheckoutButton />
                </form>}
        </>}
      </section>
    </div>
  );
}
