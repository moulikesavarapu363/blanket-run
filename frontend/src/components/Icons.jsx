import React from 'react';

export function BlanketRunLogo({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#2563EB" />
      <path
        d="M10 13.5C10 11.567 11.567 10 13.5 10H22.5C24.433 10 26 11.567 26 13.5V16.5C26 18.433 24.433 20 22.5 20H13.5C11.567 20 10 18.433 10 16.5V13.5Z"
        fill="#FFFFFF"
        fillOpacity="0.95"
      />
      <path
        d="M10 22.5C10 21.119 11.119 20 12.5 20H23.5C24.881 20 26 21.119 26 22.5V23.5C26 24.881 24.881 26 23.5 26H12.5C11.119 26 10 24.881 10 23.5V22.5Z"
        fill="#BFDBFE"
      />
      <path d="M18 7V29" stroke="#1E3A8A" strokeWidth="1.6" strokeDasharray="2 2" />
    </svg>
  );
}

export function Icon({ name, size = 18 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.8',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true'
  };

  switch (name) {
    case 'dashboard':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case 'warehouse':
      return (
        <svg {...props}>
          <path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9z" />
          <path d="M9 21V12h6v9" />
        </svg>
      );
    case 'shelter':
      return (
        <svg {...props}>
          <path d="M12 3l9 7v11H3V10l9-7z" />
          <path d="M9.5 14.5a2.5 2.5 0 0 1 5 0c0 2-2.5 3.5-2.5 3.5s-2.5-1.5-2.5-3.5z" />
        </svg>
      );
    case 'truck':
      return (
        <svg {...props}>
          <path d="M1 3h15v13H1z" />
          <path d="M16 8h4l3 3v5h-7V8z" />
          <circle cx="5.5" cy="18.5" r="2.5" />
          <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
      );
    case 'volunteer':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'bell':
      return (
        <svg {...props}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case 'blanket':
      return (
        <svg {...props}>
          <rect x="4" y="5" width="16" height="6" rx="2" />
          <rect x="4" y="13" width="16" height="6" rx="2" />
          <path d="M8 5v14" />
        </svg>
      );
    case 'jacket':
      return (
        <svg {...props}>
          <path d="M8 3l4 2 4-2 5 4-2 5-2-1v10H7V11l-2 1-2-5 5-4z" />
          <path d="M12 5v16" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...props}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...props}>
          <path d="M23 4v6h-6" />
          <path d="M1 20v-6h6" />
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    case 'menu':
      return (
        <svg {...props}>
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      );
    case 'bolt':
      return (
        <svg {...props}>
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case 'arrow':
      return (
        <svg {...props}>
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="12 5 19 12 12 19" />
        </svg>
      );
    default:
      return null;
  }
}

export function WinterHeroIllustration() {
  return (
    <svg
      viewBox="0 0 540 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', maxWidth: '520px', height: 'auto', display: 'block' }}
      aria-label="Blanket Run winter donation dispatch illustration"
    >
      <defs>
        <linearGradient id="bgGrad" x1="0" y1="0" x2="540" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id="cardShadow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0F172A" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      <rect x="10" y="10" width="520" height="380" rx="24" fill="url(#bgGrad)" stroke="#BFDBFE" strokeWidth="1.5" />

      {/* Subtle snowflakes */}
      <circle cx="80" cy="65" r="4" fill="#93C5FD" />
      <circle cx="465" cy="70" r="5" fill="#93C5FD" />
      <circle cx="315" cy="48" r="3" fill="#60A5FA" />
      <circle cx="195" cy="340" r="4" fill="#93C5FD" />
      <circle cx="445" cy="330" r="3.5" fill="#60A5FA" />

      {/* Route arc connecting Collection Point to Shelter */}
      <path
        d="M150 220 C220 120, 320 120, 390 210"
        stroke="#2563EB"
        strokeWidth="3"
        strokeDasharray="7 7"
        strokeLinecap="round"
      />

      {/* Collection Point Card */}
      <rect x="44" y="150" width="160" height="145" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="58" y="164" width="44" height="18" rx="9" fill="#EFF6FF" />
      <text x="68" y="176" fill="#1E3A8A" fontSize="9.5" fontWeight="700" fontFamily="Inter, sans-serif">
        CP-101
      </text>
      <text x="58" y="200" fill="#0F172A" fontSize="13" fontWeight="700" fontFamily="Inter, sans-serif">
        Donation Hub
      </text>
      <rect x="58" y="214" width="132" height="28" rx="7" fill="#F8FAFC" stroke="#E2E8F0" />
      <text x="68" y="232" fill="#334155" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
        Blankets: 100 avail
      </text>
      <rect x="58" y="250" width="132" height="28" rx="7" fill="#F8FAFC" stroke="#E2E8F0" />
      <text x="68" y="268" fill="#334155" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
        Jackets: 65 avail
      </text>

      {/* Atomic Lock Badge in middle */}
      <rect x="208" y="102" width="124" height="44" rx="22" fill="#0F172A" />
      <circle cx="230" cy="124" r="9" fill="#10B981" />
      <path d="M226 124l3 3 5-5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="245" y="121" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">
        Atomic Claim
      </text>
      <text x="245" y="133" fill="#93C5FD" fontSize="8.5" fontWeight="500" fontFamily="Inter, sans-serif">
        Zero Overselling
      </text>

      {/* Delivery Van Pill */}
      <rect x="220" y="210" width="102" height="36" rx="10" fill="#2563EB" />
      <text x="236" y="232" fill="#FFFFFF" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
        IN TRANSIT
      </text>

      {/* Shelter Card */}
      <rect x="336" y="150" width="160" height="145" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="350" y="164" width="60" height="18" rx="9" fill="#FEF2F2" />
      <text x="360" y="176" fill="#DC2626" fontSize="9.5" fontWeight="700" fontFamily="Inter, sans-serif">
        CRITICAL
      </text>
      <text x="350" y="200" fill="#0F172A" fontSize="13" fontWeight="700" fontFamily="Inter, sans-serif">
        Harbor Shelter
      </text>
      <rect x="350" y="214" width="132" height="28" rx="7" fill="#ECFDF5" stroke="#A7F3D0" />
      <text x="360" y="232" fill="#065F46" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
        25 Blankets En Route
      </text>
      <rect x="350" y="250" width="132" height="28" rx="7" fill="#F8FAFC" stroke="#E2E8F0" />
      <text x="360" y="268" fill="#334155" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
        15 Jackets En Route
      </text>

      {/* Bottom Cloud Architecture Tag */}
      <rect x="115" y="328" width="310" height="36" rx="18" fill="#FFFFFF" stroke="#CBD5E1" />
      <text x="140" y="350" fill="#1E3A8A" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
        Powered by AWS Lambda · API Gateway · DynamoDB
      </text>
    </svg>
  );
}
