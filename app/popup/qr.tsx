import Image from "next/image";
import QRCode from "qrcode";

export async function PopupQr({ value, label }: { value: string; label: string }) {
  const src = await QRCode.toDataURL(value, { width: 240, margin: 3, errorCorrectionLevel: "M" });
  return <Image className="popup-qr" unoptimized src={src} alt={label} width={240} height={240} />;
}
