"use client";

import { useRef, useState } from "react";

const screens = [
  { title: "팝업 운영", href: "/popup/staff" },
  { title: "현장 등록 태블릿", href: "/popup/kiosk" },
  { title: "일반 계정 쇼핑몰", href: "/presentation/customer" },
  { title: "고객 팝업", href: "/presentation/customer?view=popup" },
  { title: "팝업 상품 매대", href: "https://finish-line-popup.vercel.app/gallery/" },
  { title: "WASD 현장 시뮬레이터", href: "https://finish-line-popup.vercel.app/walkthrough.html" },
];

export function PresentationLauncher({ kioskAccess }: { kioskAccess: string }) {
  const tabs = useRef(new Map<string, Window>());
  const [blocked, setBlocked] = useState<string[] | null>(null);

  function openScreen(href: string) {
    const previous = tabs.current.get(href);
    if (previous && !previous.closed) return true;
    const tab = window.open("about:blank", "_blank");
    if (!tab) return false;
    tab.opener = null;
    if (href === "/popup/kiosk") {
      // POST through the existing tablet setup flow so the access token stays out of the URL.
      const form = tab.document.createElement("form");
      form.method = "post";
      form.action = new URL(href, window.location.origin).href;
      const input = tab.document.createElement("input");
      input.type = "hidden";
      input.name = "access";
      input.value = kioskAccess;
      form.append(input);
      tab.document.body.append(form);
      form.submit();
    } else {
      tab.location.replace(new URL(href, window.location.origin).href);
    }
    tabs.current.set(href, tab);
    return true;
  }

  return (
    <section aria-label="발표 준비">
      <button type="button" className="button" onClick={() => {
        setBlocked(screens.filter(({ href }) => !openScreen(href)).map(({ href }) => href));
      }}>발표 준비!</button>
      {blocked !== null && <div className="panel" style={{ marginTop: 12 }}>
        <p role="status">{blocked.length
          ? "브라우저가 일부 탭을 차단했습니다. 아래 버튼으로 하나씩 열 수 있습니다."
          : "시연 탭을 모두 열었습니다. 이 탭에서 쇼핑몰을 관리하면 됩니다."}</p>
        {blocked.length > 0 && <div className="popup-actions">
          {screens.filter(({ href }) => blocked.includes(href)).map(({ href, title }) =>
            <button key={href} type="button" className="button secondary" onClick={() => {
              if (openScreen(href)) setBlocked(current => current?.filter(item => item !== href) ?? []);
            }}>{title} 열기</button>)}
        </div>}
        <p>고객 계정은 휴대폰이나 별도 브라우저 프로필에서 로그인하세요. 고객용 탭에 접속 QR이 표시됩니다.</p>
      </div>}
    </section>
  );
}
