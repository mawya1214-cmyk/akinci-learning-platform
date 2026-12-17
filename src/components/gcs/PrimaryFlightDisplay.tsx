import React from 'react';

interface PrimaryFlightDisplayProps {
  speedKmh: number;
  altitudeM: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  verticalSpeedMs: number;
  aoaDeg: number;
  stallSpeedKmh: number;
  stallWarning: boolean;
  overspeedWarning: boolean;
  targetAltM?: number | null;
  targetHdgDeg?: number | null;
  targetSpdKmh?: number | null;
  flightModeLabel: string;
  activeApModes: string[];
}

export const PrimaryFlightDisplay: React.FC<PrimaryFlightDisplayProps> = ({
  speedKmh,
  altitudeM,
  headingDeg,
  pitchDeg,
  rollDeg,
  verticalSpeedMs,
  aoaDeg,
  stallSpeedKmh,
  stallWarning,
  overspeedWarning,
  targetAltM,
  targetHdgDeg,
  targetSpdKmh,
  flightModeLabel,
  activeApModes,
}) => {
  const speedKnots = Math.round(speedKmh * 0.539957);
  const altFeet = Math.round(altitudeM * 3.28084);
  const pitchShift = Math.max(-45, Math.min(45, pitchDeg * 1.9));
  const headingTicks = [-30, -15, 0, 15, 30];

  const speedPct = Math.min(100, Math.max(0, (speedKmh / 440) * 100));
  const stallBarPct = Math.min(100, (stallSpeedKmh / 440) * 100);

  return (
    <div className="rounded-xl border border-slate-700/80 bg-[#0A1018] p-3 space-y-2.5">
      {/* PFD Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 text-xs">
        <span className="font-display font-bold text-slate-100">شاشة الطيران الرئيسية (PFD)</span>
        <span className="font-mono-tech font-semibold text-emerald-400">{flightModeLabel}</span>
      </div>

      {/* Green Active Autopilot Flight Mode Annunciator Bar (FMA) */}
      {activeApModes.length > 0 && (
        <div
          aria-label="أنماط الطيار الآلي المفعلة"
          className="rounded-md border border-emerald-500/70 bg-emerald-950/60 px-2.5 py-1 text-center font-mono-tech text-[11px] font-bold tracking-wide text-emerald-300"
        >
          {activeApModes.join(' · ')}
        </div>
      )}

      {/* Heading Tape */}
      <div className="rounded-lg border border-slate-800 bg-[#070B11] px-2.5 py-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>الاتجاه (HDG)</span>
          <span className="font-mono-tech text-sm font-bold text-sky-300 tabular-nums">
            {String(Math.round(headingDeg)).padStart(3, '0')}°
          </span>
          {targetHdgDeg !== null && targetHdgDeg !== undefined && (
            <span className="font-mono-tech text-[11px] text-emerald-400 tabular-nums">
              هدف: {String(Math.round(targetHdgDeg)).padStart(3, '0')}°
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-tech text-slate-500 tabular-nums">
          {headingTicks.map((offset) => {
            const val = (((Math.round(headingDeg) + offset) % 360) + 360) % 360;
            return (
              <span key={offset} className={offset === 0 ? 'text-white font-bold' : ''}>
                {String(val).padStart(3, '0')}
              </span>
            );
          })}
        </div>
      </div>

      {/* Main PFD Center: Airspeed | Artificial Horizon | Altitude + VSI */}
      <div className="grid grid-cols-12 gap-2 items-stretch">
        {/* Airspeed Column */}
        <div className="col-span-3 flex flex-col justify-between rounded-lg border border-slate-800 bg-[#070B11] p-1.5 text-center">
          <div className="text-[10px] text-slate-400">السرعة</div>
          <div>
            <div
              className={`font-mono-tech text-base font-bold tabular-nums ${
                stallWarning || overspeedWarning ? 'text-red-400' : 'text-sky-300'
              }`}
            >
              {Math.round(speedKmh)}
            </div>
            <div className="text-[10px] text-slate-400">كم/س</div>
            <div className="font-mono-tech text-[10px] text-slate-300 tabular-nums">
              {speedKnots} عقدة
            </div>
          </div>

          <div className="relative mx-auto mt-1 h-14 w-2.5 overflow-hidden rounded bg-slate-900 border border-slate-700">
            <div
              className="absolute bottom-0 inset-x-0 bg-red-500/70"
              style={{ height: `${stallBarPct}%` }}
            />
            <div className="absolute top-0 inset-x-0 bg-red-500/70" style={{ height: '12%' }} />
            <div
              className="absolute inset-x-0 h-1 bg-white"
              style={{ bottom: `calc(${speedPct}% - 2px)` }}
            />
          </div>

          {targetSpdKmh !== null && targetSpdKmh !== undefined && (
            <div className="font-mono-tech text-[10px] text-emerald-400 tabular-nums">
              {Math.round(targetSpdKmh)}
            </div>
          )}
        </div>

        {/* Artificial Horizon SVG */}
        <div className="col-span-6 overflow-hidden rounded-lg border border-slate-700 bg-[#070B11]">
          <svg viewBox="0 0 200 170" className="h-full w-full min-h-[140px]">
            <defs>
              <clipPath id="horizonClip2">
                <rect x="4" y="4" width="192" height="162" rx="6" />
              </clipPath>
            </defs>

            <g clipPath="url(#horizonClip2)">
              <g transform={`translate(100 85) rotate(${-rollDeg}) translate(0 ${pitchShift})`}>
                <rect x="-220" y="-260" width="440" height="260" fill="#0B4F8A" />
                <rect x="-220" y="0" width="440" height="260" fill="#5C3A21" />
                <line x1="-200" y1="0" x2="200" y2="0" stroke="#F8FAFC" strokeWidth="2" />

                {[-20, -10, 10, 20].map((deg) => {
                  const y = -deg * 1.9;
                  return (
                    <g key={deg}>
                      <line
                        x1="-28"
                        y1={y}
                        x2="28"
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth="1.2"
                        strokeDasharray={deg < 0 ? '4 3' : undefined}
                      />
                      <text x="-34" y={y + 3} fill="#E2E8F0" fontSize="8" textAnchor="end">
                        {deg}
                      </text>
                    </g>
                  );
                })}
              </g>

              <path
                d="M44 40 A65 65 0 0 1 156 40"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeOpacity="0.65"
              />
              <polygon points="100,18 96,26 104,26" fill="#FBBF24" />
              <path
                d="M62 85 H86 L100 95 L114 85 H138"
                fill="none"
                stroke="#FBBF24"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="100" cy="85" r="2.2" fill="#FBBF24" />
            </g>
          </svg>
        </div>

        {/* Altitude & VSI Column */}
        <div className="col-span-3 flex flex-col justify-between rounded-lg border border-slate-800 bg-[#070B11] p-1.5 text-center">
          <div className="text-[10px] text-slate-400">الارتفاع</div>
          <div>
            <div className="font-mono-tech text-base font-bold text-emerald-300 tabular-nums">
              {Math.round(altitudeM)}
            </div>
            <div className="text-[10px] text-slate-400">متر</div>
            <div className="font-mono-tech text-[10px] text-slate-300 tabular-nums">
              {altFeet} قدم
            </div>
          </div>

          <div className="border-t border-slate-800 pt-1">
            <div className="text-[10px] text-slate-400">صعود</div>
            <div
              className={`font-mono-tech text-[11px] font-bold tabular-nums ${
                verticalSpeedMs >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {verticalSpeedMs >= 0 ? '+' : ''}
              {verticalSpeedMs.toFixed(1)}
            </div>
          </div>

          {targetAltM !== null && targetAltM !== undefined && (
            <div className="font-mono-tech text-[10px] text-emerald-400 tabular-nums">
              {Math.round(targetAltM)}م
            </div>
          )}
        </div>
      </div>

      {/* Attitude & AoA Footer Strip */}
      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
        <div className="rounded-md bg-[#070B11] border border-slate-800 py-1 px-1.5">
          <span className="text-slate-400">ميل: </span>
          <strong className="font-mono-tech text-white tabular-nums">{Math.round(pitchDeg)}°</strong>
        </div>
        <div className="rounded-md bg-[#070B11] border border-slate-800 py-1 px-1.5">
          <span className="text-slate-400">التفاف: </span>
          <strong className="font-mono-tech text-white tabular-nums">{Math.round(rollDeg)}°</strong>
        </div>
        <div className="rounded-md bg-[#070B11] border border-slate-800 py-1 px-1.5">
          <span className="text-slate-400">هجوم: </span>
          <strong
            className={`font-mono-tech tabular-nums ${
              aoaDeg > 13 ? 'text-red-400' : 'text-sky-300'
            }`}
          >
            {aoaDeg.toFixed(1)}°
          </strong>
        </div>
      </div>
    </div>
  );
};
