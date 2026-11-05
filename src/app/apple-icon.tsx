import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#b8f24e" }}>
      <svg viewBox="0 0 24 24" width="180" height="180" fill="none">
        <path d="M12 8.2V5.4" stroke="#10160a" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M12 5.6c-.3-1.9-1.7-2.9-3.6-2.9 0 1.9 1.5 3.1 3.6 2.9Z" fill="#10160a" />
        <path d="M12 6.2c.3-1.6 1.5-2.5 3.2-2.5 0 1.7-1.3 2.7-3.2 2.5Z" fill="#10160a" opacity=".75" />
        <ellipse cx="8.4" cy="13.2" rx="2.6" ry="3" fill="#10160a" />
        <ellipse cx="15.6" cy="13.2" rx="2.6" ry="3" fill="#10160a" />
        <circle cx="9.2" cy="12.2" r="1.05" fill="#fff" />
        <circle cx="16.4" cy="12.2" r="1.05" fill="#fff" />
        <path d="M9.9 18c.9 1.7 3.3 1.7 4.2 0Z" fill="#10160a" />
      </svg>
    </div>,
    size,
  );
}
