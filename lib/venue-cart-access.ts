import { createHmac, timingSafeEqual } from "node:crypto";

const lifetime = 15 * 60_000;
const idPattern = /^[a-f0-9]{24}$/;

type Purpose = "venue-cart" | "venue-link";

function signature(payload: string, purpose: Purpose) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required");
  return createHmac("sha256", secret).update("securecommerce:" + purpose + ":" + payload).digest("base64url");
}

export function issueVenueCartAccess(userId: string, ticketId: string, origin: string, ticketExpiresAt: Date, purpose: Purpose = "venue-cart") {
  const expiresAt = purpose === "venue-link" ? ticketExpiresAt.getTime() : Math.min(Date.now() + lifetime, ticketExpiresAt.getTime());
  const payload = Buffer.from(JSON.stringify({ userId, ticketId, origin, expiresAt })).toString("base64url");
  return { token: payload + "." + signature(payload, purpose), expiresAt };
}

export function readVenueCartAccess(token: string, origin: string, purpose: Purpose = "venue-cart") {
  const match = /^([A-Za-z0-9_-]{1,600})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || !timingSafeEqual(Buffer.from(match[2]), Buffer.from(signature(match[1], purpose)))) return null;
  // Only parse payloads issued by this service after verifying the signature.
  const data = JSON.parse(Buffer.from(match[1], "base64url").toString()) as {
    userId: string; ticketId: string; origin: string; expiresAt: number;
  };
  return data.origin === origin && data.expiresAt > Date.now()
    && idPattern.test(data.userId) && idPattern.test(data.ticketId) ? data : null;
}
