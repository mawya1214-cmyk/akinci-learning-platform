import React, { useRef, useState } from 'react';
import { Link2, Unlink } from 'lucide-react';

interface VerticalThrottleTrackProps {
  label: string;
  value: number;
  rpmPct: number;
  engineOn: boolean;
  onChange: (val: number) => void;
  compact?: boolean;
}

const VerticalThrottleTrack: React.FC<VerticalThrottleTrackProps> = ({
  label,
  value,
  rpmPct,
  engineOn,
  onChange,
  compact = false,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = (rect.bottom - clientY) / rect.height;
    const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    onChange(pct);
  };

  return (
    <div className="flex flex-col items-center rounded-lg border border-slate-800 bg-[#0B111A]/95 p-2 gap-1.5">
      <div className="text-[10px] font-semibold text-slate-200 whitespace-nowrap">{label}</div>

      <div
        ref={trackRef}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        tabIndex={0}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          updateFromClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            pointerIdRef.current = null;
          }
        }}
        onPointerCancel={() => {
          pointerIdRef.current = null;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') onChange(Math.min(100, value + 5));
          if (e.key === 'ArrowDown') onChange(Math.max(0, value - 5));
        }}
        className={`relative ${
          compact ? 'h-24 w-11' : 'h-28 w-12 sm:h-32 sm:w-13'
        } touch-none select-none rounded-lg border border-slate-700 bg-slate-900 cursor-ns-resize flex items-center justify-center`}
      >
        <div
          className={`absolute bottom-0 inset-x-0 rounded-b-md transition-none ${
            engineOn ? 'bg-[#008B3D]/80' : 'bg-slate-600/60'
          }`}
          style={{ height: `${value}%` }}
        />
        {/* Handle bar */}
        <div
          className="pointer-events-none absolute inset-x-0.5 h-3.5 -translate-y-1/2 rounded bg-slate-100 border border-slate-900 shadow"
          style={{ top: `${100 - value}%` }}
        />
      </div>

      <div className="text-center leading-tight">
        <div className="font-mono-tech text-[11px] font-bold text-white tabular-nums">{value}%</div>
        <div
          className={`font-mono-tech text-[10px] tabular-nums ${
            engineOn ? 'text-emerald-400' : 'text-red-400'
          }`}
        >
          {Math.round(rpmPct)} RPM
        </div>
      </div>
    </div>
  );
};

interface TouchFlightStickProps {
  pitchCmd: number;
  rollCmd: number;
  yawCmd: number;
  onChangeStick: (pitch: number, roll: number) => void;
  onStickTouchStart?: () => void;
  onChangeYaw: (yaw: number) => void;
  leftThrottle: number;
  rightThrottle: number;
  leftRpmPct: number;
  rightRpmPct: number;
  leftEngineOn: boolean;
  rightEngineOn: boolean;
  onChangeLeftThrottle: (val: number) => void;
  onChangeRightThrottle: (val: number) => void;
  compactFloating?: boolean;
}

export const TouchFlightStick: React.FC<TouchFlightStickProps> = ({
  pitchCmd,
  rollCmd,
  yawCmd,
  onChangeStick,
  onStickTouchStart,
  onChangeYaw,
  leftThrottle,
  rightThrottle,
  leftRpmPct,
  rightRpmPct,
  leftEngineOn,
  rightEngineOn,
  onChangeLeftThrottle,
  onChangeRightThrottle,
  compactFloating = false,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const yawTrackRef = useRef<HTMLDivElement | null>(null);
  const yawPointerIdRef = useRef<number | null>(null);

  const [syncEngines, setSyncEngines] = useState(true);

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = (clientX - cx) / maxR;
    let dy = (cy - clientY) / maxR;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    onChangeStick(Number(dy.toFixed(2)), Number(dx.toFixed(2)));
  };

  const updateYawFromPointer = (clientX: number) => {
    const el = yawTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = ((clientX - rect.left) / rect.width) * 2 - 1;
    onChangeYaw(Number(Math.max(-1, Math.min(1, ratio)).toFixed(2)));
  };

  const handleLeftSlider = (val: number) => {
    onChangeLeftThrottle(val);
    if (syncEngines) onChangeRightThrottle(val);
  };

  const handleRightSlider = (val: number) => {
    onChangeRightThrottle(val);
    if (syncEngines) onChangeLeftThrottle(val);
  };

  if (compactFloating) {
    return (
      <div className="pointer-events-none flex w-full items-end justify-between gap-2 px-2 pb-2">
        {/* Stick on Right (RTL first) */}
        <div className="pointer-events-auto flex flex-col items-center gap-1 rounded-xl border border-slate-700/90 bg-[#0B111A]/85 p-2">
          <div
            ref={padRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              stickPointerIdRef.current = e.pointerId;
              onStickTouchStart?.();
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickPointerIdRef.current !== e.pointerId) return;
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (stickPointerIdRef.current === e.pointerId) {
                stickPointerIdRef.current = null;
                onChangeStick(0, 0);
              }
            }}
            onPointerCancel={() => {
              stickPointerIdRef.current = null;
              onChangeStick(0, 0);
            }}
            className="relative h-28 w-28 touch-none select-none rounded-full border-2 border-slate-600 bg-[#070B11]"
          >
            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-slate-800" />
            <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px bg-slate-800" />
            <div
              className="pointer-events-none absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-[#007229]"
              style={{
                left: `${50 + rollCmd * 36}%`,
                top: `${50 - pitchCmd * 36}%`,
              }}
            />
          </div>
          <span className="text-[10px] text-slate-300">عصا القيادة</span>
        </div>

        {/* Dual Thrust on Left */}
        <div className="pointer-events-auto flex items-end gap-1.5 rounded-xl border border-slate-700/90 bg-[#0B111A]/85 p-2">
          <VerticalThrottleTrack
            label="يسار"
            value={leftThrottle}
            rpmPct={leftRpmPct}
            engineOn={leftEngineOn}
            onChange={handleLeftSlider}
            compact
          />
          <VerticalThrottleTrack
            label="يمين"
            value={rightThrottle}
            rpmPct={rightRpmPct}
            engineOn={rightEngineOn}
            onChange={handleRightSlider}
            compact
          />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-[#131C29] p-3 space-y-2.5">
      {/* Side-by-side even on narrow phones for immediate multi-touch control without scrolling */}
      <div className="grid grid-cols-2 gap-2.5 items-center">
        {/* Virtual 2D Touch Joystick */}
        <div className="flex min-w-0 flex-col items-center gap-1.5">
          <div
            ref={padRef}
            role="application"
            aria-label="عصا التحكم الافتراضية باللمس"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              stickPointerIdRef.current = e.pointerId;
              onStickTouchStart?.();
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickPointerIdRef.current !== e.pointerId) return;
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (stickPointerIdRef.current === e.pointerId) {
                stickPointerIdRef.current = null;
                onChangeStick(0, 0);
              }
            }}
            onPointerCancel={() => {
              stickPointerIdRef.current = null;
              onChangeStick(0, 0);
            }}
            className="relative h-32 w-32 sm:h-36 sm:w-36 touch-none select-none rounded-full border-2 border-slate-700 bg-[#0B111A] cursor-grab active:cursor-grabbing"
          >
            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-slate-800" />
            <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px bg-slate-800" />
            <div className="pointer-events-none absolute inset-4 rounded-full border border-dashed border-slate-800" />

            <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 text-[9px] text-slate-400">
              صعود
            </span>
            <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] text-slate-400">
              هبوط
            </span>
            <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
              يسار
            </span>
            <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
              يمين
            </span>

            <div
              className="pointer-events-none absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-[#007229] shadow-lg"
              style={{
                left: `${50 + rollCmd * 36}%`,
                top: `${50 - pitchCmd * 36}%`,
              }}
            >
              <div className="h-full w-full flex items-center justify-center">
                <div className="h-2.5 w-2.5 rounded-full bg-white/90" />
              </div>
            </div>
          </div>

          {/* Rudder / Yaw Touch Bar */}
          <div className="w-full max-w-[155px] space-y-1">
            <div className="flex items-center justify-between text-[10px] text-slate-300">
              <span>الدفة (Yaw)</span>
              <span className="font-mono-tech tabular-nums">{Math.round(yawCmd * 100)}%</span>
            </div>
            <div
              ref={yawTrackRef}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                yawPointerIdRef.current = e.pointerId;
                updateYawFromPointer(e.clientX);
              }}
              onPointerMove={(e) => {
                if (yawPointerIdRef.current !== e.pointerId) return;
                updateYawFromPointer(e.clientX);
              }}
              onPointerUp={(e) => {
                if (yawPointerIdRef.current === e.pointerId) {
                  yawPointerIdRef.current = null;
                  onChangeYaw(0);
                }
              }}
              onPointerCancel={() => {
                yawPointerIdRef.current = null;
                onChangeYaw(0);
              }}
              className="relative h-6 w-full touch-none select-none rounded-md border border-slate-700 bg-[#0B111A] cursor-ew-resize"
            >
              <div className="pointer-events-none absolute inset-y-1 left-1/2 w-px bg-slate-600" />
              <div
                className="pointer-events-none absolute top-0.5 bottom-0.5 w-4 -translate-x-1/2 rounded bg-sky-400"
                style={{ left: `${50 + yawCmd * 42}%` }}
              />
            </div>
          </div>
        </div>

        {/* Dual Vertical Engine Thrust Levers */}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-200">رافعات الدفع</span>
            <button
              type="button"
              onClick={() => setSyncEngines((s) => !s)}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                syncEngines
                  ? 'bg-[#007229]/30 text-emerald-300 border border-[#008B3D]/60'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {syncEngines ? <Link2 className="h-3 w-3" /> : <Unlink className="h-3 w-3" />}
              <span>{syncEngines ? 'ربط' : 'فصل'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <VerticalThrottleTrack
              label="أيسر"
              value={leftThrottle}
              rpmPct={leftRpmPct}
              engineOn={leftEngineOn}
              onChange={handleLeftSlider}
            />
            <VerticalThrottleTrack
              label="أيمن"
              value={rightThrottle}
              rpmPct={rightRpmPct}
              engineOn={rightEngineOn}
              onChange={handleRightSlider}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
