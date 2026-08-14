import React from 'react';

interface ConcentricDockProps {
  codexPercent: number;
  geminiPercent: number;
  edge: 'left' | 'right' | 'top' | 'bottom';
}

export const ConcentricDock: React.FC<ConcentricDockProps> = ({
  codexPercent,
  geminiPercent,
  edge,
}) => {
  const getRingColor = (percent: number) => {
    if (percent > 50) return '#10b981'; // emerald
    if (percent > 20) return '#f59e0b'; // amber
    return '#f43f5e'; // rose
  };

  const getGeminiColor = (percent: number) => {
    if (percent > 50) return '#38bdf8'; // sky
    if (percent > 20) return '#f59e0b'; // amber
    return '#f43f5e'; // rose
  };

  const outerR = 20;
  const innerR = 13;
  const outerC = 2 * Math.PI * outerR; // ~125.66
  const innerC = 2 * Math.PI * innerR; // ~81.68

  const outerDash = Math.max(1, (codexPercent / 100) * outerC);
  const innerDash = Math.max(1, (geminiPercent / 100) * innerC);

  const codexColor = getRingColor(codexPercent);
  const geminiColor = getGeminiColor(geminiPercent);
  const minPercent = Math.min(codexPercent, geminiPercent);
  const minColor = codexPercent <= geminiPercent ? codexColor : geminiColor;

  // Left: circle on right side, vertically centered
  // Right: circle on left side, vertically centered
  // Top: circle on bottom, horizontally centered
  // Bottom: circle on top, horizontally centered
  const containerClass = edge === 'left'
    ? 'w-full h-full flex items-center justify-end pr-1'
    : edge === 'right'
    ? 'w-full h-full flex items-center justify-start pl-1'
    : edge === 'top'
    ? 'w-full h-full flex items-end justify-center pb-1'
    : 'w-full h-full flex items-start justify-center pt-1';

  return (
    <div className={containerClass}>
      <div
        className="flex items-center justify-center rounded-full border-2 border-[var(--border)] bg-[var(--capsule-bg)] shadow-2xl overflow-hidden flex-shrink-0"
        style={{ width: 52, height: 52 }}
        title={`Codex 剩余 ${Math.round(codexPercent)}% | Gemini 剩余 ${Math.round(geminiPercent)}% — 鼠标移入展开`}
      >
        <svg width="52" height="52" viewBox="0 0 52 52" className="block">
          {/* Outer ring background track */}
          <circle
            cx="26" cy="26" r={outerR}
            fill="none"
            stroke="var(--border)"
            strokeWidth="4.5"
          />
          {/* Outer ring: Codex progress */}
          <circle
            cx="26" cy="26" r={outerR}
            fill="none"
            stroke={codexColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={`${outerDash} ${outerC}`}
            transform="rotate(-90 26 26)"
            className="transition-all duration-700 ease-out"
            style={{ filter: `drop-shadow(0 0 6px ${codexColor}88)` }}
          />

          {/* Inner ring background track */}
          <circle
            cx="26" cy="26" r={innerR}
            fill="none"
            stroke="var(--progress-bg)"
            strokeWidth="3.5"
          />
          {/* Inner ring: Gemini progress */}
          <circle
            cx="26" cy="26" r={innerR}
            fill="none"
            stroke={geminiColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${innerDash} ${innerC}`}
            transform="rotate(-90 26 26)"
            className="transition-all duration-700 ease-out"
            style={{ filter: `drop-shadow(0 0 5px ${geminiColor}88)` }}
          />

          {/* Center dot with glow */}
          <circle
            cx="26" cy="26" r="5"
            fill="var(--progress-bg)"
            stroke="var(--border-hover)"
            strokeWidth="1"
          />
          {/* Center pulsing dot */}
          <circle
            cx="26" cy="26" r="2.5"
            fill={minColor}
            className="animate-pulse"
            style={{ filter: `drop-shadow(0 0 4px ${minColor})` }}
          />

          {/* Center number */}
          <text
            x="26" y="28"
            textAnchor="middle"
            fill={minColor}
            fontSize="7"
            fontWeight="bold"
            fontFamily="monospace"
            style={{ filter: `drop-shadow(0 0 3px ${minColor}88)` }}
          >
            {Math.round(minPercent)}
          </text>
        </svg>
      </div>
    </div>
  );
};