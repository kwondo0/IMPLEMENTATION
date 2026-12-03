"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin, requireUser } from "@/lib/authz";
import { addCartItemsInSession } from "@/lib/cart";
import { CommerceError } from "@/lib/commerce-error";
import { getString } from "@/lib/format";
import { marathonProducts } from "@/lib/marathon-products";
import { connectDB } from "@/lib/mongodb";
import { admitPopupTicket, getPopupTicket, markPopupEntrySms, markPopupWaitingSms, parsePopupQueuePage, popupCookie, popupOrigin, popupStaffPath, popupTokenId, skipPopupTicket } from "@/lib/popup";
import { getPopupAccountAccess, popupAccountFilter, popupAccessMessage } from "@/lib/popup-access";
import { getProductForCart } from "@/lib/products";
import { Cart } from "@/models/Cart";
import { PopupTicket } from "@/models/PopupTicket";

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
  await connectDB();
  const claimed = await PopupTicket.findOneAndUpdate(
    { _id: id, status: "admitted", expiresAt: { $gt: new Date() },
      $or: [{ admittedUserId: { $exists: false } }, { admittedUserId: user.id }] },
    { $set: { admittedUserId: user.id } },
  );
  if (!claimed && !await PopupTicket.exists({ _id: id, ...popupAccountFilter(user.id) })) {
    message("/popup", "다른 계정에 연결됐거나 만료된 입장권입니다.");
  }
  jar.delete(popupCookie);
  revalidatePath("/", "layout");
  redirect("/popup");
}

export async function keepCurrentPopupAccess() {
  await requireUser();
  (await cookies()).delete(popupCookie);
  redirect("/popup");
}

export async function movePopupCartAction(data: FormData) {
  const user = await requireUser();
  const ticketId = getString(data, "ticketId");
  if (!/^[0-9a-f]{24}$/.test(ticketId)) message("/popup", "가상 매장을 다시 열어 주세요.");
  const selected = marathonProducts.map(({ id }) => ({ id, qty: Number(getString(data, id)) }))
    .filter(({ qty }) => qty !== 0);
  if (!selected.length || selected.some(({ qty }) => !Number.isInteger(qty) || qty < 1 || qty > 10)) {
    message("/popup", "품목별로 1개부터 10개까지 선택해 주세요.");
  }
  await run("/popup", async () => {
    await connectDB();
    const access = await getPopupAccountAccess(user.id, undefined, ticketId);
    if (!access) throw new CommerceError(popupAccessMessage);
    if (access.status === "transferred") return;
    const id = access._id;
    const items = await Promise.all(selected.map(async ({ id, qty }) => {
      const product = await getProductForCart(id);
      if (!product) throw new CommerceError("판매가 종료된 상품이 있습니다.");
      return { productId: product._id, qty };
    }));
    await Cart.updateOne({ userId: user.id }, { $setOnInsert: { items: [] } }, { upsert: true });
    await mongoose.connection.transaction(async (session) => {
      const ticket = await PopupTicket.findOneAndUpdate(
        { _id: id, status: "admitted", admittedUserId: user.id, expiresAt: { $gt: new Date() } },
        { $set: { status: "transferred", transferredBy: user.id } },
        { session },
      );
      if (!ticket) {
        const used = await PopupTicket.exists({ _id: id, ...popupAccountFilter(user.id), status: "transferred" }).session(session);
        if (used) return;
        throw new CommerceError("입장권을 이미 사용했거나 만료되었습니다.");
      }
      await addCartItemsInSession(user.id, items, session);
    });
  });
  message("/cart", "팝업 상품을 장바구니에 담았습니다.");
}
