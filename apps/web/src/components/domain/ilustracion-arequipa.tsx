import { useId } from "react";

/** Arcos de la galería de sillar: centro de cada vano. */
const ARCOS = Array.from({ length: 11 }, (_, i) => 60 + i * 132);
const vano = (x: number, r: number) => `M${x - r} 640V${505}a${r} ${r} 0 0 1 ${2 * r} 0V640z`;

/**
 * Portada de la página principal: el Misti al anochecer tras una galería de
 * sillar. Decorativa; se recorta por los lados en pantallas angostas.
 */
export function IlustracionArequipa({ className }: { className?: string }) {
  const base = useId();
  const cielo = `${base}cielo`;
  const ladera = `${base}ladera`;
  const sillar = `${base}sillar`;
  return (
    <svg
      aria-hidden="true"
      className={className}
      preserveAspectRatio="xMidYMax slice"
      viewBox="0 0 1440 640"
    >
      <defs>
        <radialGradient cx="0.76" cy="0.74" id={cielo} r="0.62">
          <stop offset="0" stopColor="#d1a84b" />
          <stop offset="0.3" stopColor="#a4503f" />
          <stop offset="0.62" stopColor="#4a1a38" />
          <stop offset="1" stopColor="#0b1f30" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={ladera} x1="0" x2="1" y1="0" y2="0.25">
          <stop offset="0" stopColor="#7d3a49" />
          <stop offset="1" stopColor="#3a1f3a" />
        </linearGradient>
        <linearGradient id={sillar} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f3ede4" />
          <stop offset="1" stopColor="#cfc3b6" />
        </linearGradient>
      </defs>
      <rect fill="#0b1f30" height="640" width="1440" />
      <rect fill={`url(#${cielo})`} height="640" width="1440" />
      {/* Chachani y Pichu Pichu, al fondo */}
      <path
        d="M0 452 120 372l60 22 92-74 58 34 70-44 88 70 74-16 110 74 120 40H0z"
        fill="#1b2a42"
      />
      <path d="M1180 440l84-62 52 20 54-34 70 40v90h-260z" fill="#5a2a42" />
      {/* Misti: cono, cara en sombra y nieve */}
      <path
        d="M660 480C800 440 930 330 1016 196c14-20 30-26 46-22 14 4 28-4 42-2 18 2 30 14 42 32 78 128 170 226 294 276H660z"
        fill={`url(#${ladera})`}
      />
      <path
        d="M1104 172c18 2 30 14 42 32 78 128 170 226 294 276h-250c-20-60-10-110-46-160-24-36-20-100-40-148z"
        fill="#1f1830"
        opacity="0.55"
      />
      <path
        d="M1016 196c14-20 30-26 46-22 14 4 28-4 42-2 18 2 30 14 42 32l34 53-20-8-14 30-24-34-20 44-26-46-24 38-18-34-30 28-10-22-24 12z"
        fill="#f6efe6"
      />
      <path
        d="M1104 172c18 2 30 14 42 32l34 53-20-8-14 30-24-34-8 18c-4-34 0-62-10-91z"
        fill="#c9b3b4"
      />
      {/* Loma y galería de sillar */}
      <path d="M0 476c240-34 460 10 720-6s480-30 720 0v170H0z" fill="#12283c" />
      <rect fill={`url(#${sillar})`} height="196" width="1440" y="444" />
      <rect fill="#fffaf2" height="8" width="1440" y="436" />
      <rect fill="#a99a90" height="5" width="1440" y="452" />
      {ARCOS.map((x) => (
        <g key={x}>
          <path d={vano(x, 48)} fill="#b7a99d" />
          <path d={vano(x + 4, 42)} fill="#0b1f30" />
          <rect fill="#e2d8cc" height="10" width="38" x={x + 47} y="500" />
        </g>
      ))}
    </svg>
  );
}
