import { createHmac, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import { headers } from "next/headers";
import { CommerceError } from "@/lib/commerce-error";
import { connectDB } from "@/lib/mongodb";
import { getPopupAccountClosure } from "@/lib/popup-access";
import { PopupQueue, PopupTicket, popupDisplayNumber } from "@/models/PopupTicket";

export const popupCookie = "securecommerce-popup";
export const kioskCookie = "securecommerce-popup-kiosk";
const ticketDuration = 12 * 60 * 60 * 1000;
const paceLookbackMs = 30 * 60 * 1000;
const maxActiveGapMs = 5 * 60 * 1000;

export function formatPopupWait(ahead: number, paceMs: number | null) {
  if (!ahead) return "곧 입장";
  if (paceMs === null) return "시간 산정 중";
  const seconds = Math.ceil(ahead * paceMs / 5_000) * 5;
  return seconds < 60 ? "약 " + seconds + "초" : "약 " + Math.ceil(seconds / 60) + "분";
}

async function recentAdmissionPace(now: Date, operationStartNumber: number) {
  const recent = await PopupTicket.find({
    number: { $gt: operationStartNumber },
    entrySmsAt: { $gte: new Date(now.getTime() - paceLookbackMs), $lte: now },
  }).sort({ entrySmsAt: -1 }).limit(7).select("entrySmsAt").lean();
  if (recent.length < 3 || now.getTime() - (recent[0].entrySmsAt?.getTime() ?? 0) > maxActiveGapMs) return null;
  const times = recent.flatMap((ticket) => ticket.entrySmsAt ? [ticket.entrySmsAt.getTime()] : []);
  const gaps = times.slice(1).map((instant, index) => times[index] - instant)
    .filter((gap) => gap > 0 && gap <= maxActiveGapMs)
    .sort((a, b) => a - b);
  if (gaps.length < 2) return null;
  return (gaps[Math.floor((gaps.length - 1) / 2)] + gaps[Math.floor(gaps.length / 2)]) / 2;
}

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

export function kioskReceipt(number: number, access: string, operationNumber: number) {
  const text = String(number);
  const scope = operationNumber === 1 ? access : access + ":" + operationNumber;
  return text + "." + digest("kiosk-receipt", scope + ":" + text).toString("base64url");
}

export function kioskReceiptNumber(receipt: string | null, access: string, operationNumber: number) {
  if (!receipt || !/^[1-9]\d{0,14}\.[\w-]{43}$/.test(receipt)) return null;
  const number = Number(receipt.split(".")[0]);
  return timingSafeEqual(Buffer.from(receipt), Buffer.from(kioskReceipt(number, access, operationNumber))) ? number : null;
}

export async function popupOrigin() {
  const request = await headers();
  const host = request.get("host") ?? "localhost:3000";
  const protocol = request.get("x-forwarded-proto") === "https" ? "https" : "http";
  return new URL(protocol + "://" + host).origin;
}

async function getPopupOperation() {
  await connectDB();
  const queue = await PopupQueue.findById("marathon").lean();
  return {
    operationNumber: queue?.operationNumber ?? 1,
    operationStartNumber: queue?.operationStartNumber ?? 0,
    operationStartedAt: queue?.operationStartedAt,
  };
}

export async function getPopupOperationNumber() {
  return (await getPopupOperation()).operationNumber;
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
    const current = await PopupQueue.findOneAndUpdate(key, { $inc: { revision: 1 } }, { session }).orFail();
    const operationNumber = current.operationNumber ?? 1;
    const operationStartNumber = current.operationStartNumber ?? 0;
    const now = new Date();
    const existing = await PopupTicket.findOne({
      phone, number: { $gt: operationStartNumber }, expiresAt: { $gt: now },
    }).sort({ number: -1 }).session(session);
    if (existing?.status === "revoked" || existing?.status === "purchased") {
      throw new CommerceError("이 번호의 팝업 이용이 종료되었습니다. 현장 직원에게 문의해 주세요.");
    }
    if (existing && (["waiting", "admitted", "transferred"].includes(existing.status)
      || (existing.status === "called" && existing.callUntil && existing.callUntil > now))) {
      return { number: popupDisplayNumber(existing), operationNumber };
    }
    const queue = await PopupQueue.findOneAndUpdate(key, { $inc: { lastNumber: 1 } }, { new: true, session }).orFail();
    const displayNumber = queue.lastNumber - operationStartNumber;
    await PopupTicket.create([{
      number: queue.lastNumber, displayNumber, phone, status: "waiting", expiresAt: new Date(now.getTime() + ticketDuration),
    }], { session });
    return { number: displayNumber, operationNumber };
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
  if (ticket) return popupDisplayNumber(ticket);
  const alreadyMarked = await PopupTicket.findOne({
    _id: id, status: { $ne: "dayEnded" }, waitingSmsAt: { $exists: true }, expiresAt: { $gt: now },
  }).select("number displayNumber");
  if (alreadyMarked) return popupDisplayNumber(alreadyMarked);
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
    if (existing?.status !== "dayEnded" && existing?.entrySmsAt) return popupDisplayNumber(existing);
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
    return popupDisplayNumber(next);
  });
}

export async function skipPopupTicket(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) throw new CommerceError("대기표를 확인해 주세요.");
  await connectDB();
  return mongoose.connection.transaction(async (session) => {
    await PopupQueue.updateOne({ _id: "marathon" }, { $inc: { revision: 1 } }, { session });
    const now = new Date();
    const previous = await PopupTicket.findOne({ _id: id, status: "skipped", expiresAt: { $gt: now } })
      .select("number displayNumber").session(session);
    if (previous) return popupDisplayNumber(previous);
    const head = await PopupTicket.findOne(activeWaiting(now)).sort({ number: 1 }).select("number").session(session);
    if (!head || String(head._id) !== id) throw new CommerceError("현재 첫 대기자만 미응답 처리할 수 있습니다.");
    const updated = await PopupTicket.findOneAndUpdate(
      { _id: id, ...activeWaiting(now) },
      { $set: { status: "skipped", skippedAt: now }, $unset: { callUntil: "" } },
      { session },
    );
    if (!updated) throw new CommerceError("대기표가 이미 처리됐거나 만료되었습니다.");
    return popupDisplayNumber(updated);
  });
}

export async function getPopupTicket(token: string) {
  const id = popupTokenId(token);
  if (!id) return null;
  await connectDB();
  const now = new Date();
  const ticket = await PopupTicket.findOne({ _id: id, expiresAt: { $gt: now } }).lean();
  if (!ticket) return null;
  const ownerId = ticket.admittedUserId ?? ticket.transferredBy;
  const closure = ownerId && ["waiting", "called", "admitted", "transferred"].includes(ticket.status)
    ? await getPopupAccountClosure(ownerId) : null;
  const status: typeof ticket.status | "missed" = closure ?? (ticket.status === "called" && (!ticket.callUntil || ticket.callUntil <= now)
    ? "missed" : ticket.status);
  const ahead = status === "waiting"
    ? await PopupTicket.countDocuments({ number: { $lt: ticket.number }, ...activeWaiting(now) }) : 0;
  const pace = ahead ? await recentAdmissionPace(now, (await getPopupOperation()).operationStartNumber) : null;
  return { id, expiresAt: ticket.expiresAt, number: popupDisplayNumber(ticket), status, ahead, estimatedWait: formatPopupWait(ahead, pace),
    ownerId };
}

const popupQueuePageSize = 50;

export function parsePopupQueuePage(value?: string) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function popupStaffPath(page: number) {
  return page > 1 ? "/popup/staff?page=" + page : "/popup/staff";
}

export async function getPopupQueue(requestedPage: number) {
  const operation = await getPopupOperation();
  const now = new Date();
  const filter = activeWaiting(now);
  const total = await PopupTicket.countDocuments(filter);
  const pageCount = Math.max(1, Math.ceil(total / popupQueuePageSize));
  const page = Math.min(requestedPage, pageCount);
  const offset = (page - 1) * popupQueuePageSize;
  const [waiting, admitted, skipped, pace] = await Promise.all([
    PopupTicket.find(filter).sort({ number: 1 }).skip(offset).limit(popupQueuePageSize).lean(),
    PopupTicket.find({ status: { $in: ["admitted", "transferred"] }, expiresAt: { $gt: now } })
      .sort({ entrySmsAt: -1, number: -1 }).limit(50).lean(),
    PopupTicket.find({ status: "skipped", expiresAt: { $gt: now } })
      .sort({ skippedAt: -1 }).limit(50).lean(),
    recentAdmissionPace(now, operation.operationStartNumber),
  ]);
  return { waiting, admitted, skipped, pace, page, pageCount, offset, total, ...operation };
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
  return popupDisplayNumber(result);
}
