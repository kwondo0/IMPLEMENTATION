"use server";

import { auth } from "@/auth";
import { getPopupTicket } from "@/lib/popup";
import { linkPopupTicketToAccount } from "@/lib/popup-access";
import { isPopupVenueOrigin } from "@/lib/popup-venue";
import { issueVenueCartAccess } from "@/lib/venue-cart-access";
import { CommerceError } from "@/lib/commerce-error";

export async function connectWaitingAccount(token: string, origin: string) {
  const session = await auth();
  if (
    !session?.user?.id ||
    session.user.role !== "user" ||
    !isPopupVenueOrigin(origin)
  ) {
    return { error: "일반 고객 계정으로 로그인하세요." };
  }
  const ticket = typeof token === "string" && (await getPopupTicket(token));
  if (
    !ticket ||
    !["waiting", "called", "admitted", "transferred"].includes(ticket.status)
  ) {
    return { error: "연결할 수 있는 대기표가 아닙니다." };
  }
  try {
    await linkPopupTicketToAccount(ticket.id, session.user.id, true);
    return issueVenueCartAccess(
      session.user.id,
      ticket.id,
      origin,
      ticket.expiresAt,
      "venue-link",
    );
  } catch (error) {
    if (error instanceof CommerceError) return { error: error.message };
    throw error;
  }
}
