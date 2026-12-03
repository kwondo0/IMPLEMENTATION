"use client";

import { useRef, useState } from "react";

export function SmsDraft({ phone, body, label }: { phone: string; body: string; label: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [notice, setNotice] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
      setNotice("문구를 복사했습니다. 메시지 앱에서 붙여넣으세요.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setNotice("선택된 문구를 복사한 뒤 메시지 앱에 붙여넣으세요.");
    }
  }

  return <div className="popup-sms-draft">
    <label>{label}<textarea ref={field} readOnly rows={3} value={body} /></label>
    <div className="popup-actions">
      <button className="button secondary" type="button" onClick={copy}>문구 복사</button>
      <a className="button secondary" href={"sms:" + phone}>아이폰 메시지 앱 열기</a>
    </div>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
