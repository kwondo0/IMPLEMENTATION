"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin, requireUser } from "@/lib/authz";
import { CommerceError } from "@/lib/commerce-error";
import { getString } from "@/lib/format";
import { admitPopupTicket, getPopupTicket, markPopupEntrySms, markPopupWaitingSms, parsePopupQueuePage, popupCookie, popupOrigin, popupStaffPath, popupTokenId, skipPopupTicket } from "@/lib/popup";
import { linkPopupTicketToAccount } from "@/lib/popup-access";
import { revokePopupAdmission, startPopupOperatingDay } from "@/lib/orders";

function message(path: string, text: string): never {
  redirect(path + (path.includes("?") ? "&" : "?") + "message=" + encodeURIComponent(text));
}

async function run<T>(path: string, action: () => Promise<T>) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof CommerceError) message(path, error.message);
    throw error;
  }
}

export async function startPopupOperatingDayAction(data: FormData) {
  await requireAdmin();
  const path = "/popup/staff";
  const expected = Number(getString(data, "operationNumber"));
  if (!Number.isSafeInteger(expected) || expected < 1 || getString(data, "confirm") !== "yes") {
    message(path, "운영일 초기화에 동의한 뒤 다시 시도해 주세요.");
  }
  const current = await run(path, () => startPopupOperatingDay(expected));
  revalidatePath("/", "layout");
  message(path, current + "회차 운영을 시작했습니다. 새 대기번호는 1번부터 발급됩니다.");
}

export async function recordWaitingSmsAction(data: FormData) {
  await requireAdmin();
  const path = popupStaffPath(parsePopupQueuePage(getString(data, "page")));
  const number = await run(path, () => markPopupWaitingSms(getString(data, "ticketId")));
  message(path, number + "번 대기 안내 문자 발송을 기록했습니다.");
}

export async function recordEntrySmsAction(data: FormData) {
  await requireAdmin();
  const number = await run("/popup/staff", () => markPopupEntrySms(getString(data, "ticketId")));
  message("/popup/staff", number + "번을 입장함으로 옮겼습니다.");
}

export async function skipPopupAction(data: FormData) {
  await requireAdmin();
  const number = await run("/popup/staff", () => skipPopupTicket(getString(data, "ticketId")));
  message("/popup/staff", number + "번을 미응답으로 처리했습니다.");
}

export async function admitPopupAction(data: FormData) {
  await requireAdmin();
  const number = await run("/popup/staff", () => admitPopupTicket(getString(data, "scan"), getString(data, "code")));
  message("/popup/staff", number + "번 입장을 확인했습니다.");
}

export async function revokePopupAccessAction(data: FormData) {
  await requireAdmin();
  const page = parsePopupQueuePage(getString(data, "page"));
  const path = "/popup/staff/access" + (page > 1 ? "?page=" + page : "");
  const number = await run(path, () => revokePopupAdmission(getString(data, "ticketId")));
  message(path, number + "번 입장권의 팝업 접근 권한을 회수했습니다.");
}

export async function enterPopupAction(data: FormData) {
  const token = getString(data, "ticket");
  const ticket = await getPopupTicket(token);
  if (!ticket || (ticket.status !== "admitted" && ticket.status !== "transferred")) {
    message("/popup", "운영자가 입장을 확인한 뒤 개인 대기표에서 다시 시도해 주세요.");
  }
  const jar = await cookies();
  jar.set(popupCookie, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 12 * 60 * 60,
    secure: (await popupOrigin()).startsWith("https:") });
  redirect("/popup");
}

export async function claimPopupAction(data: FormData) {
  const user = await requireUser();
  const jar = await cookies();
  const id = popupTokenId(jar.get(popupCookie)?.value);
  if (!id || id !== getString(data, "ticketId")) message("/popup", "대기표가 바뀌었습니다. 입장을 확인한 개인 대기표를 다시 열어 주세요.");
  await run("/popup", () => linkPopupTicketToAccount(id, user.id));
  jar.delete(popupCookie);
  revalidatePath("/", "layout");
  redirect("/category/popup");
}

export async function keepCurrentPopupAccess() {
  await requireUser();
  (await cookies()).delete(popupCookie);
  redirect("/category/popup");
}
