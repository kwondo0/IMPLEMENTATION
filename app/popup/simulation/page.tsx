import { requirePopupSimulation } from "@/lib/popup-simulation";
import { getFeaturedProducts } from "@/lib/products";
import { simulatorSnapshot } from "@/app/popup/simulation/actions";
import { VenueSimulation } from "@/app/popup/simulation/venue";
import "./venue.css";

export const metadata = { title: "선하트 팝업 현장 시뮬레이션", robots: { index: false, follow: false } };

export default async function PopupSimulationPage() {
  await requirePopupSimulation();
  const [visitors, products] = await Promise.all([simulatorSnapshot(), getFeaturedProducts("popup")]);
  return <VenueSimulation initial={visitors} products={products} />;
}
