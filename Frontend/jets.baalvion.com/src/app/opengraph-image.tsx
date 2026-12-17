import { ImageResponse } from "next/og";
export const alt = "Baalvion Jets — private jet charter";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  return new ImageResponse(
    (<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "linear-gradient(135deg,#05070d,#101a2e)", color: "#f4f1ea" }}>
      <div style={{ fontSize: 28, letterSpacing: 8, color: "#d4af37" }}>BAALVION JETS</div>
      <div style={{ fontSize: 76, fontWeight: 700, marginTop: 24, lineHeight: 1.05 }}>Private jet charter from any airport to anywhere in the world</div>
      <div style={{ fontSize: 30, marginTop: 32, color: "#b8c0d0" }}>Your quote from a real broker. Anywhere in the world.</div>
    </div>), size);
}
