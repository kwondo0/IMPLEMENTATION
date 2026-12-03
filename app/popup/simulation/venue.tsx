"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { ProductImage } from "@/app/storefront";
import { formatWon } from "@/lib/format";
import type { ProductSummary } from "@/lib/products";
import { simulateVisit } from "@/app/popup/simulation/actions";
import { simulationPeople, type SimulationVisitor } from "@/app/popup/simulation/people";

const places = [
  { id: "start", name: "현장 입구", detail: "방문객 출발", col: 0, row: 1 },
  { id: "tablet", name: "등록 테이블", detail: "현장 태블릿", col: 0, row: 0 },
  { id: "waiting", name: "대기 구역", detail: "휴대폰으로 순번 확인", col: 1, row: 1 },
  { id: "staff", name: "운영 데스크", detail: "대기 안내 및 입장 호출", col: 1, row: 0 },
  { id: "gate", name: "입장 게이트", detail: "호출된 방문객 입장", col: 2, row: 1 },
  { id: "shop", name: "팝업 스토어", detail: "SecureCommerce", col: 2, row: 0 },
] as const;

type Place = (typeof places)[number]["id"];
const labels: Record<string, string> = {
  new: "등록 전", waiting: "대기 중", admitted: "입장 가능", transferred: "입장 가능",
  purchased: "구매 완료", skipped: "대기 종료", revoked: "접근 종료",
};

export function VenueSimulation({ initial, products }: { initial: SimulationVisitor[]; products: ProductSummary[] }) {
  const [visitors, setVisitors] = useState(initial);
  const [selected, setSelected] = useState<string>(simulationPeople[0].id);
  const [positions, setPositions] = useState<Record<string, Place>>({});
  const [shopId, setShopId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const visitor = visitors.find(({ id }) => id === selected);
  const location = positions[selected] ?? "start";
  const buyer = visitors.find(({ id }) => id === shopId);
  const firstWaiting = visitors.filter(({ status }) => status === "waiting")
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))[0]?.id;

  useEffect(() => {
    const modal = dialog.current;
    if (shopId && modal && !modal.open) modal.showModal();
  }, [shopId]);

  function move(place: Place) {
    setPositions(previous => ({ ...previous, [selected]: place }));
  }

  function command(action: string, person: string, product?: string) {
    setNotice("");
    startTransition(async () => {
      const result = await simulateVisit(action, person, product);
      setVisitors(result.visitors);
      if (result.error) setNotice(result.error);
      else if (action === "open-shop") setShopId(person);
    });
  }

  return <div className="container venue">
    <header className="venue-header">
      <div><h1>선하트 팝업 현장 운영</h1><p>방문객을 선택해 등록 테이블에서 쇼핑몰까지 이동하세요.</p></div>
      <Image src="/store/marathon/mascot.webp" alt="" width={88} height={88} />
    </header>
    <div className="venue-grid">
      <section className="venue-board" aria-label="현장 배치도" onKeyDown={(event) => {
        const origin = places.find(({ id }) => id === location);
        if (!origin || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const col = origin.col + Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const row = origin.row + Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        const next = places.find((place) => place.col === col && place.row === row);
        if (next) move(next.id);
      }}>
        {places.map((place) => <button key={place.id} className={"venue-place venue-place-" + place.id} type="button"
          style={{ gridColumn: place.col + 1, gridRow: place.row + 1 }} aria-pressed={location === place.id}
          onClick={() => move(place.id)}>
          <strong>{place.name}</strong><span>{place.detail}</span>
        </button>)}
        {simulationPeople.map((person, index) => {
          const position = places.find(({ id }) => id === (positions[person.id] ?? "start")) ?? places[0];
          return <button key={person.id} type="button" className="venue-person" aria-pressed={selected === person.id}
            aria-label={person.name + " 휴대폰 보기"}
            style={{ left: ((position.col + .22 + index * .22) / 3 * 100) + "%", top: ((position.row + .35) / 2 * 100) + "%", background: person.color }}
            onClick={() => setSelected(person.id)}><span>{person.initials}</span></button>;
        })}
      </section>
      <aside className="panel venue-phone">
        <h2>{simulationPeople.find(({ id }) => id === selected)?.name}의 휴대폰</h2>
        <p role="status">{labels[visitor?.status ?? "new"] ?? "대기 중"}{visitor?.number ? " · " + visitor.number + "번" : ""}</p>
        {visitor?.waitingNotice && <div className="venue-message">대기번호 {visitor.number}번{visitor.rank !== undefined && <small>현재 {visitor.rank}번째</small>}</div>}
        {visitor?.entryNotice && ["admitted", "transferred"].includes(visitor.status) && <div className="venue-message">
          {visitor.linked ? "입장 확인 완료" : "지금 입장하세요"}
        </div>}
        {location === "tablet" && visitor?.status === "new" && <button className="button" disabled={pending} type="button"
          onClick={() => command("register", selected)}>태블릿에 번호 등록</button>}
        {location === "shop" && visitor?.linked && ["admitted", "transferred"].includes(visitor.status) && <button className="button" disabled={pending} type="button"
          onClick={() => command("open-shop", selected)}>팝업 쇼핑몰 열기</button>}
        {location === "gate" && (visitor?.entryNotice && visitor.status === "admitted" && !visitor.linked
          ? <button className="button" type="button" disabled={pending} onClick={() => command("enter-gate", selected)}>입장 게이트 통과</button>
          : <p>{visitor?.linked ? "매장 구역으로 이동하세요." : "입장 안내를 기다려 주세요."}</p>)}
        {notice && !shopId && <p className="notice" role="alert">{notice}</p>}
      </aside>
    </div>
    <section className="panel venue-operator">
      <h2>운영 데스크</h2>
      {simulationPeople.map((person) => {
        const state = visitors.find(({ id }) => id === person.id);
        const waiting = state?.status === "waiting";
        return <div className="venue-operator-row" key={person.id}>
          <strong>{person.name}{state?.number && " · " + state.number + "번"}</strong>
          <span>{labels[state?.status ?? "new"] ?? "대기 중"}</span>
          <button className="button secondary" type="button" disabled={pending || !waiting || state.waitingNotice}
            onClick={() => command("waiting-message", person.id)} aria-label={person.name + " 대기 안내"}>대기 안내</button>
          <button className="button" type="button" disabled={pending || !waiting || !state.waitingNotice || firstWaiting !== person.id}
            onClick={() => command("entry-message", person.id)} aria-label={person.name + " 입장 호출"}>입장 호출</button>
        </div>;
      })}
    </section>
    <dialog ref={dialog} onClose={() => { setShopId(null); setNotice(""); }} className="venue-shop" aria-labelledby="venue-shop-title">
      {buyer && <div>
        <header><div><h2 id="venue-shop-title">SecureCommerce 마라톤 팝업</h2><p>{simulationPeople.find(({ id }) => id === buyer.id)?.name}의 쇼핑몰</p></div>
          <button className="button secondary" type="button" onClick={() => dialog.current?.close()}>닫기</button></header>
        {notice && <p className="notice" role="alert">{notice}</p>}
        {buyer.status !== "purchased" && <ul className="venue-goods">{products.map((product) =>
          <li key={product.id}>
            <div className="venue-product-image"><ProductImage product={product} sizes="110px" decorative /></div>
            <div><strong>{product.name}</strong><p>{formatWon(product.price)}</p></div>
            <button className="button secondary" type="button" disabled={pending || product.stock < 1}
              aria-label={product.name + " 장바구니 담기"} onClick={() => command("add", buyer.id, product.id)}>
              {product.stock ? "담기" : "품절"}
            </button>
          </li>)}</ul>}
        <section className="venue-checkout">
          <h3>장바구니</h3>
          {buyer.cart.length ? <ul>{buyer.cart.map((item) => <li key={item.name}>
            {item.name} × {item.qty} · {formatWon(item.subtotal)}
          </li>)}</ul> : <p>담긴 상품이 없습니다.</p>}
          {buyer.status === "purchased" ? <p role="status">구매 완료 · 팝업 접근 종료</p>
            : buyer.order?.status === "PENDING" ? <button className="button" type="button" disabled={pending}
              onClick={() => command("pay", buyer.id)}>모의 결제하기 · {formatWon(buyer.order.total)}</button>
              : <button className="button" type="button" disabled={pending || buyer.cart.length === 0}
                onClick={() => command("order", buyer.id)}>주문서 만들기</button>}
        </section>
      </div>}
    </dialog>
  </div>;
}
