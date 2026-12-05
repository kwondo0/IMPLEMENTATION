import { NextRequest, NextResponse } from "next/server";
import { popupName } from "@/lib/marathon-products";
import { CommerceError } from "@/lib/commerce-error";
import { getString } from "@/lib/format";
import { getPopupOperationNumber, kioskAccessValid, kioskCookie, kioskReceipt, kioskReceiptNumber, popupOrigin, registerPopupTicket } from "@/lib/popup";

const kioskPath = "/popup/kiosk";
const heading = popupName + " 현장 등록";

function screen(content: string, status = 200) {
  return new Response(
    '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>현장 대기 등록 | SecureCommerce</title><style>' +
    '*,*::before,*::after{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:#f8efd8;color:#123b30;font:16px system-ui,sans-serif}main{width:min(100%,540px);padding:clamp(22px,5vw,46px);border-radius:24px;background:#fffdf7;border:1px solid #dcd4b9}h1{font-size:clamp(24px,5vw,40px);margin:0 0 24px}form,label{display:grid;gap:12px}form{gap:20px}input,button{font:inherit}input[type=tel]{padding:14px;border:1px solid #9caca3;border-radius:10px;width:100%;font-size:1.4rem}label.consent{display:flex;align-items:flex-start;gap:9px}input[type=checkbox]{accent-color:#175644;min-width:20px;min-height:20px}button,a.next{display:inline-block;border:0;border-radius:10px;padding:14px 18px;background:#175644;color:white;font-weight:700;text-decoration:none;cursor:pointer}button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid #976000;outline-offset:3px}.number{font-weight:850;font-size:clamp(48px,12vw,88px);margin:0}.notice{color:#a22b22}p{line-height:1.5}' +
    "</style></head><body><main><h1>" + heading + "</h1>" + content + "</main></body></html>",
    { status, headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "strict-origin",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    } },
  );
}

function registration(error?: string) {
  const escapedError = error?.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return screen(
    (escapedError ? '<p class="notice" role="alert">' + escapedError + "</p>" : "") +
    '<form method="post" action="' + kioskPath + '">' +
    '<label>방문객 휴대폰 번호<input name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="010-0000-0000" maxlength="15" required></label>' +
    '<label class="consent"><input type="checkbox" name="consent" value="yes" required>대기와 입장 안내를 위해 휴대폰 번호를 사용하고, 등록 후 최대 12시간 동안 보관하는 데 동의합니다.</label>' +
    '<button type="submit">대기표 발급</button></form>',
    error ? 400 : 200,
  );
}

export async function GET(request: NextRequest) {
  const scope = request.cookies.get(kioskCookie)?.value;
  if (scope && kioskAccessValid(scope)) {
    const receipt = request.nextUrl.searchParams.get("receipt");
    const number = receipt ? kioskReceiptNumber(receipt, scope, await getPopupOperationNumber()) : null;
    if (number === null) return registration();
    return screen('<p role="status">등록이 완료되었습니다.</p><p class="number">' + number + "번</p>" +
      '<p>운영자가 문자로 대기표를 안내합니다.</p><a class="next" href="' + kioskPath + '">다음 방문객 등록</a>');
  }
  const access = request.nextUrl.searchParams.get("access");
  if (!access && request.headers.get("sec-fetch-site") === "cross-site") {
    return screen('<p>운영자가 연결한 태블릿에서 현장 등록을 계속할 수 있습니다.</p>' +
      '<a class="next" href="' + kioskPath + '">등록 화면으로 이동</a>');
  }
  if (!access || !kioskAccessValid(access)) return screen("<p>운영자가 발급한 태블릿 연결 QR을 열어 주세요.</p>", 403);
  // The validated token only contains numbers, letters, a dot, hyphens, and underscores.
  return screen('<form method="post" action="' + kioskPath + '">' +
    '<input type="hidden" name="access" value="' + access + '">' +
    '<button type="submit">이 태블릿을 등록 화면으로 사용</button></form>');
}

export async function POST(request: NextRequest) {
  const origin = await popupOrigin();
  if (request.headers.get("origin") !== origin) return screen("<p>등록 화면을 다시 열어 주세요.</p>", 403);
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return screen("<p>요청 형식이 올바르지 않습니다.</p>", 415);
  }
  const data = await request.formData();
  const access = getString(data, "access");
  if (access) {
    if (!kioskAccessValid(access)) return screen("<p>연결 링크가 만료되었습니다.</p>", 403);
    const response = new NextResponse(null, { status: 303, headers: { Location: kioskPath, "Cache-Control": "no-store" } });
    response.cookies.set(kioskCookie, access, {
      httpOnly: true, sameSite: "strict", secure: origin.startsWith("https:"), path: kioskPath, maxAge: 4 * 60 * 60,
    });
    return response;
  }
  const scope = request.cookies.get(kioskCookie)?.value;
  if (!scope || !kioskAccessValid(scope)) {
    return screen("<p>등록 연결이 만료되었습니다. 운영자에게 새 연결 QR을 요청해 주세요.</p>", 403);
  }
  if (getString(data, "consent") !== "yes") return registration("연락처 사용 동의를 확인해 주세요.");
  try {
    const { number, operationNumber } = await registerPopupTicket(getString(data, "phone"));
    return new NextResponse(null, {
      status: 303,
      headers: { Location: kioskPath + "?receipt=" + kioskReceipt(number, scope, operationNumber), "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof CommerceError) return registration(error.message);
    throw error;
  }
}
