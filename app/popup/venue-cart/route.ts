import mongoose from "mongoose";
import { addCartItemsInSession, getCartDetails } from "@/lib/cart";
import { CommerceError } from "@/lib/commerce-error";
import { isMarathonProduct } from "@/lib/marathon-products";
import { getPopupAccountAccess, lockPopupCheckout } from "@/lib/popup-access";
import { isPopupVenueOrigin } from "@/lib/popup-venue";
import { getFeaturedProducts, getProductForCart } from "@/lib/products";
import { issueVenueCartAccess, readVenueCartAccess } from "@/lib/venue-cart-access";
import { Cart } from "@/models/Cart";

const baseHeaders = { "Cache-Control": "no-store", Vary: "Origin" };
const allowedHeaders = (origin: string) => ({ ...baseHeaders, "Access-Control-Allow-Origin": origin });

export function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  if (!isPopupVenueOrigin(origin)) return new Response(null, { status: 403, headers: baseHeaders });
  return new Response(null, { status: 204, headers: {
    ...allowedHeaders(origin),
    "Access-Control-Allow-Methods": "POST",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!isPopupVenueOrigin(origin)) return new Response(null, { status: 403, headers: baseHeaders });
  const headers = allowedHeaders(origin);
  const respond = (data: object, status = 200) => Response.json(data, { status, headers });
  const authorization = request.headers.get("authorization");
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("action" in body)) {
    return respond({ error: "장바구니 요청을 확인해 주세요." }, 400);
  }
  const access = authorization?.startsWith("Bearer ") && readVenueCartAccess(authorization.slice(7), origin, body.action === "activate" ? "venue-link" : "venue-cart");
  if (!access) return respond({ error: "장바구니 연결이 만료되었습니다. 쇼핑몰 계정을 다시 연결해 주세요." }, 401);

  const { userId, ticketId } = access;
  const admission = await getPopupAccountAccess(userId, undefined, ticketId);
  if (!admission) {
    return respond({ error: "이 입장권의 팝업 이용이 종료되었습니다." }, 403);
  }

  if (body.action === "activate") return respond(issueVenueCartAccess(userId, ticketId, origin, admission.expiresAt));

  try {
    if (body.action === "add" && "productId" in body && typeof body.productId === "string"
      && isMarathonProduct(body.productId)) {
      const product = await getProductForCart(body.productId);
      if (!product) return respond({ error: "판매가 종료된 상품입니다." }, 409);
      await Cart.updateOne({ userId }, { $setOnInsert: { items: [] } }, { upsert: true });
      await mongoose.connection.transaction(async (session) => {
        await lockPopupCheckout(userId, session);
        if (!await getPopupAccountAccess(userId, session, ticketId)) {
          throw new CommerceError("이 입장권의 팝업 이용이 종료되었습니다.");
        }
        await addCartItemsInSession(userId, [{ productId: product._id, qty: 1 }], session);
      });
    } else if (body.action !== "read") {
      return respond({ error: "팝업 상품을 선택해 주세요." }, 400);
    }

    const items = await getCartDetails(userId);
    const cartCount = items.filter(({ productId, popupLocked }) => !popupLocked && isMarathonProduct(productId))
      .reduce((sum, item) => sum + item.qty, 0);
    if (body.action === "add") return respond({ cartCount });
    const products = await getFeaturedProducts("popup");
    return respond({ cartCount, products: products.map(({ id, name, price, stock, image, subtitle, description, specs }) => ({
      id, name, price, stock, image, subtitle, description, specs,
    })) });
  } catch (error) {
    if (error instanceof CommerceError) return respond({ error: error.message }, 409);
    throw error;
  }
}
