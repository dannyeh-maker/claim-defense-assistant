"use client";

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = "h-10 w-10" }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label="理賠攻防與權益健檢助手 Logo"
    >
      <defs>
        <linearGradient id="navClaimBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#132944" />
          <stop offset="100%" stopColor="#24578f" />
        </linearGradient>
        <linearGradient id="navGoldAccent" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id="navCheckBadge" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      <rect width="512" height="512" rx="112" fill="url(#navClaimBg)" />
      <path
        d="M256 64 L104 120 V248 C104 348 168 426 256 456 C344 426 408 348 408 248 V120 L256 64 Z"
        fill="rgba(255,255,255,0.08)"
        stroke="url(#navGoldAccent)"
        strokeWidth="18"
        strokeLinejoin="round"
      />
      <path
        d="M180 148 H292 L332 188 V344 C332 356 322 366 310 366 H180 C168 366 158 356 158 344 V170 C158 158 168 148 180 148 Z"
        fill="#ffffff"
      />
      <path d="M292 148 V188 H332 Z" fill="#cbd5e1" />
      <rect x="206" y="182" width="16" height="48" rx="4" fill="#dc2626" />
      <rect x="190" y="198" width="48" height="16" rx="4" fill="#dc2626" />
      <rect x="252" y="198" width="54" height="12" rx="6" fill="#94a3b8" />
      <rect x="190" y="252" width="116" height="12" rx="6" fill="#64748b" />
      <rect x="190" y="282" width="96" height="12" rx="6" fill="#94a3b8" />
      <rect x="190" y="312" width="72" height="12" rx="6" fill="#cbd5e1" />
      <circle
        cx="332"
        cy="340"
        r="64"
        fill="url(#navCheckBadge)"
        stroke="#132944"
        strokeWidth="14"
      />
      <path
        d="M302 340 L323 361 L364 318"
        fill="none"
        stroke="#ffffff"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
