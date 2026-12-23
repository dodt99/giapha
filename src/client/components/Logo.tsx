/**
 * Biểu tượng của app: chấm trên là thủy tổ, mái đình cong đầu đao cũng là thanh
 * nối của cây gia phả, ba chấm dưới là con cháu. Cùng hình với public/favicon.svg.
 */
export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="5 6 54 52" className={className} fill="currentColor" aria-hidden="true">
      <circle cx="32" cy="14.3" r="5.3" />
      <path
        d="M10 32.5C19 36.5 28 32.7 32 25.5C36 32.7 45 36.5 54 32.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="49.7" r="5.3" />
      <circle cx="32" cy="49.7" r="5.3" />
      <circle cx="47" cy="49.7" r="5.3" />
    </svg>
  );
}
