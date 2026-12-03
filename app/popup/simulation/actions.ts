"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { addCartItem, getCartDetails } from "@/lib/cart";
import { CommerceError } from "@/lib/commerce-error";
import { isMarathonProduct } from "@/lib/marathon-products";
import { connectDB } from "@/lib/mongodb";
import { createOrder, getOrders, payOrder } from "@/lib/orders";
import { markPopupEntrySms, markPopupWaitingSms, registerPopupTicket } from "@/lib/popup";
import { linkPopupTicketToAccount, requirePopupPurchase } from "@/lib/popup-access";
import { requirePopupSimulation } from "@/lib/popup-simulation";
import { getProductForCart } from "@/lib/products";
import { PopupTicket } from "@/models/PopupTicket";
import { User } from "@/models/User";
import { simulationPeople, type SimulationPerson, type SimulationVisitor } from "@/app/popup/simulation/people";

const email = (id: string) => "popup-simulation-" + id + "@example.test";
const activeTicket = (person: SimulationPerson) => PopupTicket.findOne({
  phone: person.phone, expiresAt: { $gt: new Date() },
}).sort({ number: -1 }).lean();

async function snapshot(): Promise<SimulationVisitor[]> {
  return Promise.all(simulationPeople.map(async (person) => {
    const [ticket, account] = await Promise.all([activeTicket(person), User.findOne({ email: email(person.id) }).select("_id").lean()]);
    const userId = account ? String(account._id) : null;
    const [items, orders, ahead] = await Promise.all([
      userId ? getCartDetails(userId) : [],
      userId ? getOrders(userId) : [],
      ticket?.status === "waiting" ? PopupTicket.countDocuments({
        number: { $lt: ticket.number },
        expiresAt: { $gt: new Date() },
        $or: [{ status: "waiting" }, { status: "called", callUntil: { $gt: new Date() } }],
      }) : null,
    ]);
    const order = orders[0];
    return { id: person.id, number: ticket?.number, status: ticket?.status ?? "new",
      waitingNotice: Boolean(ticket?.waitingSmsAt), entryNotice: Boolean(ticket?.entrySmsAt),
      linked: Boolean(userId && ticket?.admittedUserId === userId),
      rank: ahead === null ? undefined : ahead + 1,
      cart: items.map(({ name, qty, subtotal }) => ({ name, qty, subtotal })),
      order: order && { id: order.id, status: order.status, total: order.totalAmount },
    };
  }));
}

export async function simulatorSnapshot() {
  await requirePopupSimulation();
  await connectDB();
  return snapshot();
}

export async function simulateVisit(command: string, personId: string, productId = "") {
  await requirePopupSimulation();
  await connectDB();
  const person = simulationPeople.find((item) => item.id === personId);
  if (!person) return { error: "방문객을 선택해 주세요.", visitors: await snapshot() };
  try {
    if (command === "register") {
      const address = email(person.id);
      if (!await User.exists({ email: address })) {
        await User.updateOne({ email: address }, { $setOnInsert: {
          name: person.name, passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 10), role: "user",
        } }, { upsert: true });
      }
      await registerPopupTicket(person.phone);
    } else {
      const ticket = await activeTicket(person);
      const account = await User.findOne({ email: email(person.id), role: "user" }).select("_id").lean();
      if (!ticket || !account) throw new CommerceError("접수 테이블에서 방문객 등록을 먼저 진행해 주세요.");
      const id = String(ticket._id);
      const userId = String(account._id);
      switch (command) {
        case "waiting-message": await markPopupWaitingSms(id); break;
        case "entry-message": await markPopupEntrySms(id); break;
        case "enter-gate": await linkPopupTicketToAccount(id, userId); break;
        case "open-shop": await requirePopupPurchase(userId); break;
        case "add": {
          await requirePopupPurchase(userId);
          if (!isMarathonProduct(productId)) throw new CommerceError("팝업 상품을 선택해 주세요.");
          const product = await getProductForCart(productId);
          if (!product) throw new CommerceError("판매가 종료된 상품입니다.");
          await addCartItem(userId, product._id, 1);
          break;
        }
        case "order": await createOrder(userId); break;
        case "pay": {
          const pending = (await getOrders(userId)).find((order) => order.status === "PENDING");
          if (!pending) throw new CommerceError("결제 대기 주문이 없습니다.");
          await payOrder(pending.id, userId);
          break;
        }
        default: throw new CommerceError("지원되지 않는 시연 동작입니다.");
      }
    }
    return { visitors: await snapshot() };
  } catch (error) {
    if (error instanceof CommerceError) return { error: error.message, visitors: await snapshot() };
    throw error;
  }
}
