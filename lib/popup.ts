import { createHmac, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import { headers } from "next/headers";
import { CommerceError } from "@/lib/commerce-error";
import { connectDB } from "@/lib/mongodb";
import { PopupQueue, PopupTicket } from "@/models/PopupTicket";

export const popupCookie = "securecommerce-popup";
export const kioskCookie = "securecommerce-popup-kiosk";
const ticketDuration = 12 * 60 * 60 * 1000;
export const popupMinutesPerTeam = 3;

function digest(purpose: string, id: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET 환경 변수를 설정해 주세요.");
  return createHmac("sha256", secret).update("securecommerce-popup:" + purpose + ":" + id).digest();
}

export function popupToken(id: string, purpose: "ticket" | "admit" = "ticket") {
  return id + "." + digest(purpose, id).toString("base64url");
}

export function popupTokenId(token?: string, purpose: "ticket" | "admit" = "ticket") {
  if (!token || !/^[0-9a-f]{24}\.[\w-]{43}$/.test(token)) return null;
  const [id, signature] = token.split(".");
  const expected = digest(purpose, id).toString("base64url");
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? id : null;
}

export function admissionCode(id: string) {
  return String(digest("code", id).readUInt32BE() % 1_000_000).padStart(6, "0");
}

export function kioskAccessToken() {
  const hour = 60 * 60 * 1000;
  const expiry = String((Math.floor(Date.now() / hour) + 4) * hour);
  return expiry + "." + digest("kiosk", expiry).toString("base64url");
}

export function kioskAccessValid(token?: string) {
  if (!token || !/^\d{13}\.[\w-]{43}$/.test(token)) return false;
  const [expiry, signature] = token.split(".");
  if (Number(expiry) <= Date.now()) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(digest("kiosk", expiry).toString("base64url")));
}

export async function popupOrigin() {
  const request = await headers();
  const host = request.get("host") ?? "localhost:3000";
  const protocol = request.get("x-forwarded-proto") === "https" ? "https" : "http";
  return new URL(protocol + "://" + host).origin;
}

export async function registerPopupTicket(rawPhone: string) {
  if (!/^[\d -]{10,15}$/.test(rawPhone)) throw new CommerceError("휴대폰 번호를 확인해 주세요.");
  const phone = rawPhone.replace(/[ -]/g, "");
  if (!/^010\d{8}$/.test(phone)) throw new CommerceError("010으로 시작하는 휴대폰 번호를 입력해 주세요.");
  await connectDB();
  await PopupQueue.updateOne({ _id: "marathon" }, { $setOnInsert: { lastNumber: 0 } }, { upsert: true });
  return mongoose.connection.transaction(async (session) => {
    // Serialize queue mutations so duplicate registrations and concurrent calls share one ordering.
    const key = { _id: "marathon" };
    await PopupQueue.updateOne(key, { $inc: { revision: 1 } }, { session });
    const now = new Date();
    const existing = await PopupTicket.findOne({ phone, expiresAt: { $gt: now } }).sort({ number: -1 }).session(session);
    if (existing && (existing.status === "waiting" || existing.status === "admitted"
      || (existing.status === "called" && existing.callUntil && existing.callUntil > now))) {
      return existing.number;
    }
    const queue = await PopupQueue.findOneAndUpdate(key, { $inc: { lastNumber: 1 } }, { new: true, session }).orFail();
    const [ticket] = await PopupTicket.create([{
      number: queue.lastNumber, phone, status: "waiting", expiresAt: new Date(now.getTime() + ticketDuration),
    }], { session });
    return ticket.number;
  });
}

function activeWaiting(now: Date) {
  return {
    expiresAt: { $gt: now },
    $or: [{ status: "waiting" }, { status: "called", callUntil: { $gt: now } }],
  };
}

export async function markPopupWaitingSms(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) throw new CommerceError("대기표를 확인해 주세요.");
  await connectDB();
  const now = new Date();
  const ticket = await PopupTicket.findOneAndUpdate(
    { _id: id, ...activeWaiting(now), waitingSmsAt: { $exists: false } },
    { $set: { waitingSmsAt: now } },
  );
  if (ticket) return ticket.number;
  const alreadyMarked = await PopupTicket.findOne({ _id: id, waitingSmsAt: { $exists: true }, expiresAt: { $gt: now } }).select("number");
  if (alreadyMarked) return alreadyMarked.number;
  throw new CommerceError("현재 대기 중인 방문객만 발송을 기록할 수 있습니다.");
}

export async function markPopupEntrySms(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) throw new CommerceError("대기표를 확인해 주세요.");
  await connectDB();
  return mongoose.connection.transaction(async (session) => {
    // Serialize admission with registration and other manual admissions.
    await PopupQueue.updateOne({ _id: "marathon" }, { $inc: { revision: 1 } }, { session });
    const now = new Date();
    const existing = await PopupTicket.findOne({ _id: id, expiresAt: { $gt: now } }).session(session);
    if (existing?.entrySmsAt) return existing.number;
    const next = await PopupTicket.findOne(activeWaiting(now)).sort({ number: 1 }).session(session);
    if (!next || String(next._id) !== id) throw new CommerceError("현재 대기열의 첫 방문객부터 입장시켜 주세요.");
    if (!next.waitingSmsAt) throw new CommerceError("대기 안내 문자를 보낸 뒤 발송을 먼저 기록해 주세요.");
    const result = await PopupTicket.updateOne(
      { _id: id, ...activeWaiting(now) },
      { $set: { status: "admitted", entrySmsAt: now }, $unset: { callUntil: "" } },
      { session },
    );
    if (result.modifiedCount !== 1) {
      throw new CommerceError("이 대기표는 이미 처리됐거나 만료되었습니다.");
    }
    return next.number;
  });
}

export async function getPopupTicket(token: string) {
  const id = popupTokenId(token);
  if (!id) return null;
  await connectDB();
  const now = new Date();
  const ticket = await PopupTicket.findOne({ _id: id, expiresAt: { $gt: now } }).lean();
  if (!ticket) return null;
  const status: typeof ticket.status | "missed" = ticket.status === "called" && (!ticket.callUntil || ticket.callUntil <= now)
    ? "missed" : ticket.status;
  const ahead = status === "waiting" ? await PopupTicket.countDocuments({
    number: { $lt: ticket.number },
    ...activeWaiting(now),
  }) : 0;
  return { id, number: ticket.number, status, ahead, estimatedMinutes: ahead * popupMinutesPerTeam };
}

export async function getPopupQueue() {
  await connectDB();
  const now = new Date();
  return Promise.all([
    PopupTicket.find(activeWaiting(now)).sort({ number: 1 }).limit(50).lean(),
    PopupTicket.find({ status: { $in: ["admitted", "transferred"] }, expiresAt: { $gt: now } })
      .sort({ entrySmsAt: -1, number: -1 }).limit(50).lean(),
  ]);
}

export async function admitPopupTicket(scan: string, code: string) {
  const id = popupTokenId(scan, "admit");
  const now = new Date();
  const current = { status: "called", expiresAt: { $gt: now }, callUntil: { $gt: now } };
  await connectDB();
  const ticket = id
    ? { _id: id }
    : /^\d{6}$/.test(code) && !scan ? await PopupTicket.findOne(current).select("_id").lean() : null;
  if (!ticket || (!id && admissionCode(String(ticket._id)) !== code)) {
    throw new CommerceError("호출 중인 입장 QR 또는 6자리 코드를 확인해 주세요.");
  }
  const result = await PopupTicket.findOneAndUpdate({ ...current, _id: ticket._id }, { $set: { status: "admitted" } });
  if (!result) throw new CommerceError("이미 처리했거나 호출이 만료된 대기표입니다.");
  return result.number;
}
