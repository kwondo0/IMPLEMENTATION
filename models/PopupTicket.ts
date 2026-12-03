import { model, models, Schema, type Model } from "mongoose";

type TicketFields = {
  number: number;
  phone: string;
  status: "waiting" | "called" | "admitted" | "transferred" | "skipped" | "revoked" | "purchased";
  callUntil?: Date;
  waitingSmsAt?: Date;
  entrySmsAt?: Date;
  skippedAt?: Date;
  expiresAt: Date;
  admittedUserId?: string;
  transferredBy?: string;
};

const ticketSchema = new Schema<TicketFields>({
  number: { type: Number, required: true, unique: true },
  phone: { type: String, required: true },
  status: { type: String, enum: ["waiting", "called", "admitted", "transferred", "skipped", "revoked", "purchased"], required: true },
  callUntil: Date,
  waitingSmsAt: Date,
  entrySmsAt: Date,
  skippedAt: Date,
  expiresAt: { type: Date, required: true, expires: 0 },
  admittedUserId: String,
  transferredBy: String,
});
ticketSchema.index({ status: 1, number: 1 });
ticketSchema.index({ phone: 1, expiresAt: 1 });
ticketSchema.index({ admittedUserId: 1, expiresAt: 1 });
ticketSchema.index({ entrySmsAt: -1 }, { sparse: true });

export const PopupTicket = (models.PopupTicket as Model<TicketFields> | undefined)
  ?? model<TicketFields>("PopupTicket", ticketSchema);

type QueueFields = { _id: string; lastNumber: number; revision: number };
const queueSchema = new Schema<QueueFields>({
  _id: String,
  lastNumber: { type: Number, default: 0 },
  revision: { type: Number, default: 0 },
});
export const PopupQueue = (models.PopupQueue as Model<QueueFields> | undefined)
  ?? model<QueueFields>("PopupQueue", queueSchema);
