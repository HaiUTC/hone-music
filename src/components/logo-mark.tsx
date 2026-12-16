/** Biểu tượng Rhythm: vòng đen ngoài, nền trắng, nốt nhạc đôi đen. Kích thước đặt bằng className (vd. "size-8"); dùng làm avatar của admin. */
export default function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <span className={`relative block shrink-0 rounded-full bg-black ${className}`}>
      {/* inset (không phải padding): % của padding tính theo bề rộng phần tử cha nên làm đĩa trắng co về 0 */}
      <span className="absolute inset-[6%] flex items-center justify-center rounded-full bg-white text-black">
        <svg viewBox="0 0 100 100" className="size-[62%]" fill="currentColor" aria-hidden>
          {/* thanh ngang nối hai nốt */}
          <path d="M37 22.5 83 10v16L37 38.5Z" />
          {/* hai thân nốt */}
          <rect x="37" y="22" width="9" height="55" />
          <rect x="74" y="12" width="9" height="53" />
          {/* hai đầu nốt (elip nghiêng) */}
          <ellipse cx="29" cy="77" rx="16" ry="12" transform="rotate(-22 29 77)" />
          <ellipse cx="66" cy="65" rx="16" ry="12" transform="rotate(-22 66 65)" />
        </svg>
      </span>
    </span>
  );
}
