import mongoose, { type Types } from "mongoose";
import { CommerceError } from "@/lib/commerce-error";
import { connectDB } from "@/lib/mongodb";
import { isMarathonProduct, popupProductDisplayName } from "@/lib/marathon-products";
import { getPopupAccountAccess, requirePopupPurchase } from "@/lib/popup-access";
import { findActiveProduct, productImageSource } from "@/lib/products";
import { Cart } from "@/models/Cart";
import { Product } from "@/models/Product";

export async function getCartDetails(userId: string) {
  await connectDB();
  const cart = await Cart.findOne({ userId }).lean();
  if (!cart) return [];

  const hasPopupItems = cart.items.some((item) => isMarathonProduct(String(item.productId)));
  const access = hasPopupItems ? await getPopupAccountAccess(userId) : null;
  const visible = cart.items.filter((item) => access || !isMarathonProduct(String(item.productId)));
  const products = await Product.find({ _id: { $in: visible.map((item) => item.productId) } }).lean();
  const productMap = new Map(products.map((product) => [String(product._id), product]));

  return cart.items.map((item) => {
    const productId = String(item.productId);
    const popupLocked = !access && isMarathonProduct(productId);
    const product = productMap.get(productId);
    const activeProduct = product?.deletedAt ? undefined : product;
    return {
      productId,
      name: popupLocked ? "입장 확인이 필요한 상품" : popupProductDisplayName(productId, product?.name ?? "삭제된 상품"),
      popupLocked,
      unitPrice: activeProduct?.price ?? 0,
      availableStock: activeProduct?.stock ?? 0,
      qty: item.qty,
      subtotal: (activeProduct?.price ?? 0) * item.qty,
      available: Boolean(activeProduct),
      image: activeProduct && productImageSource(String(item.productId), activeProduct.imageVersion),
    };
  });
}

export async function addCartItem(userId: string, productId: Types.ObjectId, qty: number) {
  await Cart.updateOne({ userId }, { $setOnInsert: { items: [] } }, { upsert: true });
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await addCartItemsInSession(userId, [{ productId, qty }], session);
    });
  } finally {
    await session.endSession();
  }
}

export async function addCartItemsInSession(
  userId: string,
  items: { productId: Types.ObjectId; qty: number }[],
  session: mongoose.ClientSession,
) {
  if (items.some(({ productId }) => isMarathonProduct(String(productId)))) {
    await requirePopupPurchase(userId, session);
  }
  const cart = await Cart.findOne({ userId }).session(session);
  if (!cart) throw new CommerceError("장바구니에 상품을 담을 수 없습니다.");
  for (const { productId, qty } of items) {
    const product = await findActiveProduct(productId).session(session);
    if (!product) throw new CommerceError("판매가 종료된 상품이 있습니다.");
    const existing = cart.items.find((item) => item.productId.equals(productId));
    const nextQty = (existing?.qty ?? 0) + qty;
    if (nextQty > product.stock) throw new CommerceError(popupProductDisplayName(String(productId), product.name) + "의 주문 수량이 현재 재고보다 많습니다.");
    if (existing) existing.qty = nextQty;
    else cart.items.push({ productId, qty });
  }
  await cart.save({ session });
}
