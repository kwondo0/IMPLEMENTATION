import { model, models, Schema, type Model } from "mongoose";

type TicketFields = {
  number: number;
  displayNumber?: number;
  phone: string;
  status: "waiting" | "called" | "admitted" | "transferred" | "skipped" | "revoked" | "purchased" | "dayEnded";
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
  displayNumber: Number,
  phone: { type: String, required: true },
  status: { type: String, enum: ["waiting", "called", "admitted", "transferred", "skipped", "revoked", "purchased", "dayEnded"], required: true },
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

type QueueFields = {
  _id: string;
  lastNumber: number;
  revision: number;
  operationNumber?: number;
  operationStartNumber?: number;
  operationStartedAt?: Date;
};
const queueSchema = new Schema<QueueFields>({
  _id: String,
  lastNumber: { type: Number, default: 0 },
  revision: { type: Number, default: 0 },
  operationNumber: Number,
  operationStartNumber: Number,
  operationStartedAt: Date,
});
export const PopupQueue = (models.PopupQueue as Model<QueueFields> | undefined)
  ?? model<QueueFields>("PopupQueue", queueSchema);

export function popupDisplayNumber(ticket: Pick<TicketFields, "displayNumber" | "number">) {
  return ticket.displayNumber ?? ticket.number;
}
