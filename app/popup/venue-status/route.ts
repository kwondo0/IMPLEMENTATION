import { getPopupTicket } from "@/lib/popup";
import { popupVenueOrigin } from "@/lib/popup-venue";

const headers = {
  "Access-Control-Allow-Origin": popupVenueOrigin,
  "Cache-Control": "no-store",
  Vary: "Origin",
};

export function OPTIONS(request: Request) {
  if (request.headers.get("origin") !== popupVenueOrigin) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: {
    ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type",
  } });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== popupVenueOrigin) return new Response(null, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("ticket" in body) || typeof body.ticket !== "string") {
    return Response.json({ status: "unavailable" }, { status: 400, headers });
  }
  const ticket = await getPopupTicket(body.ticket);
  if (!ticket) return Response.json({ status: "unavailable" }, { status: 404, headers });
  return Response.json({
    status: ticket.status, number: ticket.number, ahead: ticket.ahead, estimatedWait: ticket.estimatedWait,
  }, { headers });
}
