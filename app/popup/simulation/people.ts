export const simulationPeople = [
  { id: "dawn", name: "서연", initials: "서", color: "#f0a53a", phone: "01000009801" },
  { id: "pace", name: "민준", initials: "민", color: "#76b899", phone: "01000009802" },
  { id: "finish", name: "지우", initials: "지", color: "#ed9384", phone: "01000009803" },
] as const;

export type SimulationPerson = (typeof simulationPeople)[number];
export type SimulationVisitor = {
  id: string;
  number?: number;
  status: string;
  waitingNotice: boolean;
  entryNotice: boolean;
  linked: boolean;
  rank?: number;
  cart: { name: string; qty: number; subtotal: number }[];
  order?: { id: string; status: string; total: number };
};
