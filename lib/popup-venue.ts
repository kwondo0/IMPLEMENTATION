export const popupVenueOrigin = "https://iljae627.github.io";

const venueOrigins = [
  popupVenueOrigin,
  "https://finish-line-popup.vercel.app",
  "https://sunheart-popup-venue.vercel.app",
];

export function isPopupVenueOrigin(origin: unknown): origin is string {
  return typeof origin === "string" && venueOrigins.includes(origin);
}
