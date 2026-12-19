/**
 * Siluet Rumah Gadang (atap gonjong 4 tanduk) + barisan motif ukiran "itiak pulang patang",
 * digambar dengan kode (tanpa aset gambar). Setiap garis memakai `pathLength={1}` agar bisa
 * dianimasikan "dilukis" lewat CSS stroke-dashoffset (lihat IntroTransition).
 */
import type { CSSProperties } from 'react';

const GOLD = '#C89B3C';
const GOLD_LIGHT = '#E8C77A';

/** Urutan gambar garis (indeks → jeda animasi). */
function order(i: number): CSSProperties {
  return { '--i': i } as CSSProperties;
}

const ROOF_OUTER =
  'M28 44 Q58 96 80 102 Q106 96 124 30 Q150 94 200 97 Q250 94 276 30 Q294 96 320 102 Q342 96 372 44 L322 146 L78 146 Z';
const ROOF_INNER = 'M52 72 Q80 112 124 52 Q156 108 200 110 Q244 108 276 52 Q320 112 348 72';
const ROOF_EAVE = 'M70 132 L330 132';
const WALL = 'M86 146 L314 146 L302 214 L98 214 Z';
const WALL_CARVING =
  'M100 160 L110 152 L120 160 L130 152 L140 160 L150 152 L160 160 L170 152 L180 160 L190 152 L200 160 L210 152 L220 160 L230 152 L240 160 L250 152 L260 160 L270 152 L280 160 L290 152 L300 160';
const FLOOR = 'M92 214 L308 214 M96 226 L304 226';
const PILLARS =
  'M110 226 L110 258 M140 226 L140 258 M170 226 L170 258 M230 226 L230 258 M260 226 L260 258 M290 226 L290 258';
const STAIRS =
  'M186 258 L192 214 M214 258 L208 214 M188 248 L212 248 M189 238 L211 238 M190 228 L210 228';
const GROUND = 'M24 262 L376 262';

/** Satu ekor itik bergaya ukiran (badan melengkung + kepala). */
const DUCK = 'M0 10 Q6 2 12 8 Q15 1 19 4 L23 5 L19 7 Q18 14 8 14 Q2 14 0 10 Z';
const DUCK_STEP = 30;
const DUCKS = Array.from({ length: 16 }, (_, i) => -DUCK_STEP + i * DUCK_STEP);

export interface RumahGadangSvgProps {
  className?: string;
  /** Tampilkan barisan motif itiak pulang patang di bawah rumah. */
  showMotif?: boolean;
}

export function RumahGadangSvg({ className, showMotif = true }: RumahGadangSvgProps) {
  return (
    <svg
      data-testid="rumah-gadang-svg"
      viewBox="0 0 400 300"
      className={className}
      role="img"
      aria-label="Siluet Rumah Gadang dengan atap gonjong"
      fill="none"
      stroke={GOLD}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <clipPath id="intro-motif-band">
          <rect x="20" y="268" width="360" height="24" />
        </clipPath>
      </defs>

      {/* Atap gonjong */}
      <path className="intro-stroke" pathLength={1} d={ROOF_OUTER} strokeWidth={3} style={order(0)} />
      <path className="intro-stroke" pathLength={1} d={ROOF_INNER} strokeWidth={1.6} stroke={GOLD_LIGHT} style={order(1)} />
      <path className="intro-stroke" pathLength={1} d={ROOF_EAVE} strokeWidth={1.4} style={order(2)} />

      {/* Badan rumah + ukiran dinding */}
      <path className="intro-stroke" pathLength={1} d={WALL} strokeWidth={2.4} style={order(3)} />
      <path className="intro-stroke" pathLength={1} d={WALL_CARVING} strokeWidth={1.2} stroke={GOLD_LIGHT} style={order(4)} />
      {[114, 146, 236, 268].map((x, i) => (
        <rect
          key={x}
          className="intro-stroke"
          pathLength={1}
          x={x}
          y={172}
          width={18}
          height={26}
          rx={2}
          strokeWidth={1.6}
          style={order(5 + i * 0.25)}
        />
      ))}

      {/* Pintu tengah — titik pintu terbuka */}
      <rect
        className="intro-stroke intro-door"
        pathLength={1}
        x={187}
        y={168}
        width={26}
        height={46}
        rx={2}
        strokeWidth={2}
        style={order(6)}
      />
      <path className="intro-stroke" pathLength={1} d="M200 168 L200 214" strokeWidth={1.2} style={order(6.5)} />

      {/* Lantai, tiang, tangga, tanah */}
      <path className="intro-stroke" pathLength={1} d={FLOOR} strokeWidth={2} style={order(7)} />
      <path className="intro-stroke" pathLength={1} d={PILLARS} strokeWidth={2} style={order(8)} />
      <path className="intro-stroke" pathLength={1} d={STAIRS} strokeWidth={1.6} style={order(8.5)} />
      <path className="intro-stroke" pathLength={1} d={GROUND} strokeWidth={1.2} stroke={GOLD_LIGHT} style={order(9)} />

      {/* Motif ukiran itiak pulang patang (itik pulang petang) */}
      {showMotif && (
        <g className="intro-motif" clipPath="url(#intro-motif-band)">
          <g className="intro-ducks">
            {DUCKS.map((x) => (
              <path
                key={x}
                d={DUCK}
                transform={`translate(${x} 272)`}
                fill={GOLD}
                fillOpacity={0.85}
                stroke={GOLD_LIGHT}
                strokeWidth={0.8}
              />
            ))}
          </g>
        </g>
      )}
    </svg>
  );
}
