import { getPopupTicket } from "@/lib/popup";
import { isPopupVenueOrigin } from "@/lib/popup-venue";

const headers = {
  "Cache-Control": "no-store",
  Vary: "Origin",
};

export function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  if (!isPopupVenueOrigin(origin)) return new Response(null, { status: 403, headers });
  const venueHeaders = { ...headers, "Access-Control-Allow-Origin": origin };
  return new Response(null, { status: 204, headers: {
    ...venueHeaders, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type",
  } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!isPopupVenueOrigin(origin)) return new Response(null, { status: 403, headers });
  const venueHeaders = { ...headers, "Access-Control-Allow-Origin": origin };
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("ticket" in body) || typeof body.ticket !== "string") {
    return Response.json({ status: "unavailable" }, { status: 400, headers: venueHeaders });
  }
  const ticket = await getPopupTicket(body.ticket);
  if (!ticket) return Response.json({ status: "unavailable" }, { status: 404, headers: venueHeaders });
  return Response.json({
    status: ticket.status, number: ticket.number, ahead: ticket.ahead, estimatedWait: ticket.estimatedWait,
  }, { headers: venueHeaders });
}
