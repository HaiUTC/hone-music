import { ImageResponse } from "next/og";

/** Logo Rhythm (vòng đen ngoài, nền trắng, nốt nhạc đôi đen) — cùng hình với logo-mark.tsx / icon.svg. */
const Logo = ({ size }: { size: number }) => (
  <div style={{ width: size, height: size, borderRadius: size, background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
    <div style={{ width: size * 0.88, height: size * 0.88, borderRadius: size, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 100 100" fill="#000">
        <path d="M37 22.5 83 10v16L37 38.5Z" />
        <rect x="37" y="22" width="9" height="55" />
        <rect x="74" y="12" width="9" height="53" />
        <ellipse cx="29" cy="77" rx="16" ry="12" transform="rotate(-22 29 77)" />
        <ellipse cx="66" cy="65" rx="16" ry="12" transform="rotate(-22 66 65)" />
      </svg>
    </div>
  </div>
);

/** Icon vuông (apple-touch-icon): logo trên nền tối, chừa lề để iOS bo góc không cắt logo. */
export const iconImage = (size: number) =>
  new ImageResponse(<div style={{ width: size, height: size, background: "#121212", display: "flex", alignItems: "center", justifyContent: "center" }}><Logo size={size * 0.8} /></div>, { width: size, height: size });

/** Ảnh chia sẻ 1200×630 (Open Graph / Twitter): logo + tên + khẩu hiệu. */
export const shareImage = (title: string, subtitle: string) =>
  new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg,#1f1f1f,#121212 60%)", display: "flex", alignItems: "center", padding: 96, gap: 64, color: "#fff" }}>
        <Logo size={260} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 120, fontWeight: 800, letterSpacing: -3 }}>{title}</div>
          <div style={{ fontSize: 44, color: "#b3b3b3", marginTop: 12 }}>{subtitle}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
