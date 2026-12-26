import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 112,
        background: "#0875e8",
        color: "white",
        fontSize: 300,
        fontWeight: 900,
        letterSpacing: -24
      }}
    >
      P
    </div>,
    { ...size }
  );
}
