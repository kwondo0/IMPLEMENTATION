import { cache } from "react";
import mongoose from "mongoose";
import type { ClientSession } from "mongoose";
import { auth } from "@/auth";
import { CommerceError } from "@/lib/commerce-error";
import { connectDB } from "@/lib/mongodb";
import { popupProductIds } from "@/lib/marathon-products";
import { Order } from "@/models/Order";
import { PopupQueue, PopupTicket } from "@/models/PopupTicket";
import { User } from "@/models/User";

export const popupAccessMessage = "입장 확인을 받은 계정만 팝업 상품을 구매할 수 있습니다.";

export function popupOwnerFilter(userId: string) {
  return {
    $or: [
      { admittedUserId: userId },
      { admittedUserId: { $exists: false }, status: "transferred", transferredBy: userId },
    ],
  };
}

export function popupAccountFilter(userId: string) {
  return { ...popupOwnerFilter(userId), expiresAt: { $gt: new Date() }, status: { $in: ["admitted", "transferred"] } };
}

export async function getPopupAccountClosure(userId: string, session?: ClientSession) {
  const account = await User.findById(userId).select("popupRevokedAt popupPurchasedAt").session(session ?? null).lean();
  if (!account || account.popupRevokedAt) return "revoked" as const;
  if (account.popupPurchasedAt) return "purchased" as const;
  // Orders paid before this policy was added are still eligible purchase history.
  const purchased = await Order.exists({
    userId, status: { $in: ["PAID", "SHIPPING", "DELIVERED"] }, "items.productId": { $in: popupProductIds },
  }).session(session ?? null);
  return purchased ? "purchased" as const : null;
}

export async function getPopupAccountAccess(userId?: string, session?: ClientSession, ticketId?: string) {
  if (!userId) return null;
  await connectDB();
  const ticket = await PopupTicket.findOne({ ...popupAccountFilter(userId), ...(ticketId ? { _id: ticketId } : {}) })
    .sort({ number: -1 }).select("number status expiresAt").session(session ?? null).lean();
  return ticket && !await getPopupAccountClosure(userId, session) ? ticket : null;
}

export async function lockPopupCheckout(userId: string, session: ClientSession) {
  await PopupQueue.updateOne({ _id: "marathon" }, { $inc: { revision: 1 } }, { session });
  await requirePopupPurchase(userId, session);
  const locked = await User.updateOne(
    { _id: userId, popupRevokedAt: null, popupPurchasedAt: null },
    { $inc: { popupCheckoutRevision: 1 } },
    { session },
  );
  if (!locked.matchedCount) throw new CommerceError(popupAccessMessage);
}

export async function finishPopupPurchase(userId: string, session: ClientSession) {
  await User.updateOne({ _id: userId }, { $set: { popupPurchasedAt: new Date() } }, { session });
  await PopupTicket.updateMany(
    { ...popupOwnerFilter(userId), status: { $in: ["admitted", "transferred"] } },
    { $set: { status: "purchased" } },
    { session },
  );
}

export async function linkPopupTicketToAccount(ticketId: string, userId: string, allowWaiting = false) {
  await connectDB();
  await mongoose.connection.transaction(async (session) => {
    const closure = await getPopupAccountClosure(userId, session);
    if (closure) throw new CommerceError(closure === "purchased"
      ? "이미 팝업 구매를 마쳤습니다."
      : "운영자가 팝업 접근을 종료했습니다.");
    const locked = await User.updateOne(
      { _id: userId, popupRevokedAt: null, popupPurchasedAt: null },
      { $inc: { popupCheckoutRevision: 1 } },
      { session },
    );
    if (!locked.matchedCount) throw new CommerceError(popupAccessMessage);
    const now = new Date();
    const states = allowWaiting
      ? { $or: [{ status: { $in: ["waiting", "admitted"] } }, { status: "called", callUntil: { $gt: now } }] }
      : { status: "admitted" };
    const linked = await PopupTicket.findOneAndUpdate(
      { _id: ticketId, $and: [states], expiresAt: { $gt: now },
        $or: [{ admittedUserId: { $exists: false } }, { admittedUserId: userId }] },
      { $set: { admittedUserId: userId } },
      { session },
    );
    if (!linked && !await PopupTicket.exists({ _id: ticketId, ...popupAccountFilter(userId) }).session(session)) {
      throw new CommerceError("다른 계정에 연결됐거나 만료된 입장권입니다.");
    }
  });
}

export async function requirePopupPurchase(userId: string, session?: ClientSession) {
  if (!await getPopupAccountAccess(userId, session)) throw new CommerceError(popupAccessMessage);
}

export const getPopupViewer = cache(async () => {
  const session = await auth();
  const access = await getPopupAccountAccess(session?.user?.id);
  return { session, access };
});
