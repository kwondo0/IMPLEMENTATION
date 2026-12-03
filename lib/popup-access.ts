import { cache } from "react";
import type { ClientSession } from "mongoose";
import { auth } from "@/auth";
import { CommerceError } from "@/lib/commerce-error";
import { connectDB } from "@/lib/mongodb";
import { PopupTicket } from "@/models/PopupTicket";

export const popupAccessMessage = "입장 확인을 받은 계정만 팝업 상품을 구매할 수 있습니다.";

export function popupAccountFilter(userId: string) {
  return {
    expiresAt: { $gt: new Date() },
    status: { $in: ["admitted", "transferred"] },
    $or: [
      { admittedUserId: userId },
      { admittedUserId: { $exists: false }, status: "transferred", transferredBy: userId },
    ],
  };
}

export async function getPopupAccountAccess(userId?: string, session?: ClientSession, ticketId?: string) {
  if (!userId) return null;
  await connectDB();
  const query = PopupTicket.findOne({ ...popupAccountFilter(userId), ...(ticketId ? { _id: ticketId } : {}) })
    .sort({ number: -1 }).select("number status expiresAt").lean();
  return session ? query.session(session) : query;
}

export async function requirePopupPurchase(userId: string, session?: ClientSession) {
  if (!await getPopupAccountAccess(userId, session)) throw new CommerceError(popupAccessMessage);
}

export const getPopupViewer = cache(async () => {
  const session = await auth();
  const access = await getPopupAccountAccess(session?.user?.id);
  return { session, access };
});
