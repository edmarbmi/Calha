import React from 'react';

interface MoonGlyphProps {
  fraction: number; // 0 = New, 0.25 = First Quarter, 0.5 = Full, 0.75 = Last Quarter
  size?: number;
  className?: string;
}

export const MoonGlyph: React.FC<MoonGlyphProps> = ({fraction, size = 24, className = ''}) => {
  // Normalize 0..1
  const f = ((fraction % 1) + 1) % 1;
  const r = 42;
  const cx = 50;
  const cy = 50;

  // Build SVG path for illuminated portion
  // Waxing (0..0.5): right side lit. Waning (0.5..1): left side lit.
  const isWaxing = f <= 0.5;
  const angle = f * 2 * Math.PI;
  const rx = Math.abs(Math.cos(angle)) * r;

  let litPath = '';
  if (f < 0.02 || f > 0.98) {
    litPath = '';
  } else if (f > 0.48 && f < 0.52) {
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  } else if (isWaxing) {
    // Outer arc: right semicircle top->bottom (sweep=1)
    // Inner arc: bottom->top; sweep=0 for crescent (f<0.25), sweep=1 for gibbous (f>0.25)
    const innerSweep = f < 0.25 ? 0 : 1;
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
  } else {
    // Outer arc: left semicircle top->bottom (sweep=0)
    // Inner arc: bottom->top; sweep=0 for gibbous (f<0.75), sweep=1 for crescent (f>0.75)
    const innerSweep = f < 0.75 ? 0 : 1;
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
    >
      <circle cx={cx} cy={cy} r={r} fill="#1e293b" stroke="#64748b" strokeWidth="3" strokeOpacity="0.45" />
      {litPath && <path d={litPath} fill="#fde68a" />}
      {/* Subtle lunar maria shading */}
      {litPath && (
        <g opacity="0.14">
          <circle cx="42" cy="40" r="8" fill="#0f172a" />
          <circle cx="62" cy="56" r="10" fill="#0f172a" />
          <circle cx="52" cy="30" r="5" fill="#0f172a" />
        </g>
      )}
    </svg>
  );
};
