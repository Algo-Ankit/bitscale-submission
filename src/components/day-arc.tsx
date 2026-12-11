import { useId } from "react";

const CX = 120;
const CY = 112;
const R = 96;
const TICKS = 13;

interface Props {
  progress: number;
  className?: string;
  rising?: boolean;
  live?: boolean;
}

function tick(index: number) {
  const angle = Math.PI - (index / (TICKS - 1)) * Math.PI;
  const round = (value: number) => Math.round(value * 100) / 100;
  const at = (radius: number) => [round(CX + radius * Math.cos(angle)), round(CY - radius * Math.sin(angle))];
  const [x1, y1] = at(R + 7);
  const [x2, y2] = at(R + 13);
  return { x1, y1, x2, y2 };
}

export function DayArc({ progress, className, rising = false, live = false }: Props) {
  const clamped = Math.min(1, Math.max(0, progress));
  const clipId = useId();
  const reached = Math.round(clamped * (TICKS - 1));

  return (
    <svg viewBox="0 0 240 124" className={className} aria-hidden>
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width="240" height={CY + 1} />
        </clipPath>
      </defs>
      <line x1="8" x2="232" y1={CY} y2={CY} className="stroke-line" strokeWidth="2" strokeLinecap="round" />
      <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" className="stroke-line" strokeWidth="2" />
      <path
        d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
        fill="none"
        className="stroke-sun"
        strokeWidth="2.5"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1 1"
        style={{ strokeDashoffset: 1 - clamped, transition: "stroke-dashoffset 700ms var(--ease-io)" }}
      />
      {Array.from({ length: TICKS }, (_, i) => (
        <line
          key={i}
          {...tick(i)}
          strokeWidth="2"
          strokeLinecap="round"
          className={i <= reached && clamped > 0 ? "stroke-ink" : "stroke-line"}
          style={{ transition: "stroke 240ms ease" }}
        />
      ))}
      <g clipPath={`url(#${clipId})`}>
        <g
          className={rising ? "animate-sun-rise" : undefined}
          style={{
            transform: `rotate(${clamped * 180}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: "transform 700ms var(--ease-io)",
          }}
        >
          {live && (
            <circle
              cx={CX - R}
              cy={CY}
              r="11"
              className="animate-ripple fill-sun/40"
              style={{ transformOrigin: `${CX - R}px ${CY}px` }}
            />
          )}
          <circle cx={CX - R} cy={CY} r="11" className="fill-sun" />
        </g>
      </g>
    </svg>
  );
}
