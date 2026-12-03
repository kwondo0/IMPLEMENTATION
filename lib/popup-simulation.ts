import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/authz";
import { popupOrigin } from "@/lib/popup";

export async function simulationAvailable() {
  if (process.env.POPUP_SIMULATION_ENABLED !== "true") return false;
  try {
    const database = new URL(process.env.MONGODB_URI ?? "");
    const origin = new URL(await popupOrigin());
    const local = ["localhost", "127.0.0.1", "[::1]"];
    return database.protocol === "mongodb:" && local.includes(database.hostname)
      && database.pathname === "/securecommerce_popup_simulation" && local.includes(origin.hostname);
  } catch {
    return false;
  }
}

export async function requirePopupSimulation() {
  if (!await simulationAvailable()) notFound();
  await requireAdmin();
}
