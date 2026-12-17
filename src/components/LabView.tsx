import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Fan,
  Info,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Wind,
} from 'lucide-react';
import { AIRCRAFT_PARTS, AIRCRAFT_PARTS_LIST, CAMERA_PRESETS } from '../data/aircraftParts';
import { AircraftPartId, CameraPresetId, LabMode } from '../types/curriculum';
import { AkinciLabCanvas } from './AkinciLabCanvas';

interface LabViewProps {
  onOpenLessonForPart: (lessonId: number) => void;
  onStartCurriculum: () => void;
  lastVisitedLessonId?: number;
}

const PART_TO_LESSON_MAP: Record<AircraftPartId, number> = {
  fuselage: 3,
  wings: 4,
  engines: 5,
  tail: 7,
  satcom: 8,
  sensors: 6,
  surfaces: 7,
  gear: 3,
};

export const LabView: React.FC<LabViewProps> = ({
  onOpenLessonForPart,
  onStartCurriculum,
  lastVisitedLessonId = 1,
}) => {
  const [selectedPart, setSelectedPart] = useState<AircraftPartId | null>('wings');
  const [mode, setMode] = useState<LabMode>('explore');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('perspective');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [angleOfAttackDeg, setAngleOfAttackDeg] = useState(6);
  const [throttlePct, setThrottlePct] = useState(68);

  const activePartInfo = selectedPart ? AIRCRAFT_PARTS[selectedPart] : AIRCRAFT_PARTS.fuselage;

  const handleResetView = () => {
    setSelectedPart(null);
    setExplodeAmount(0);
    setCameraPreset('perspective');
    setCameraTrigger((n) => n + 1);
  };

  return (
    <section aria-labelledby="lab-heading" className="mx-auto w-full max-w-[1400px] overflow-x-hidden px-4 py-6 sm:px-6">
      {/* Header Intro Banner */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-800 pb-5">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>منصة شباب السودان التقنية</span>
            <span aria-hidden="true">·</span>
            <span>نموذج تعليمي تفاعلي ثلاثي الأبعاد</span>
            <span aria-hidden="true">·</span>
            <span>تطوير: معاوية إسماعيل إبراهيم</span>
          </div>
          <h1
            id="lab-heading"
            className="mt-1.5 font-display text-2xl font-extrabold text-white sm:text-3xl lg:text-4xl [text-wrap:balance]"
          >
            مختبر طائرة بيرقدار أقنجي
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
            قم بتدوير النموذج ثلاثي الأبعاد بحرية، وتكبيره، والنقر على أي مكون لاستكشاف وظيفته
            الهندسية، أو تفعيل عرض خطوط تدفق الهواء وقوة الرفع وعمل المحركين التوربينيين.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartCurriculum}
            className="inline-flex items-center gap-2 rounded-lg bg-[#007229] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#008b3d] transition-colors cursor-pointer"
          >
            <BookOpen className="h-4 w-4" />
            <span>
              {lastVisitedLessonId > 1
                ? `متابعة من آخر درس (الفصل ${lastVisitedLessonId})`
                : 'ابدأ الفصول التعليمية (10 فصول)'}
            </span>
          </button>
        </div>
      </div>

      {/* Two-Zone Interactive Lab Layout (65% 3D Stage / 35% Explanation Deck) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Right/Primary Stage in RTL: 3D Viewport + Controls */}
        <div className="lg:col-span-8 min-w-0 flex flex-col gap-4">
          <AkinciLabCanvas
            selectedPart={selectedPart}
            onSelectPart={(part) => setSelectedPart(part)}
            mode={mode}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            isPlaying={isPlaying}
            explodeAmount={explodeAmount}
            angleOfAttackDeg={angleOfAttackDeg}
            throttlePct={throttlePct}
          />

          {/* Compact Lab Controls Deck (outside WebGL canvas for zero viewport occlusion) */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4 space-y-4">
            {/* Row 1: Learning Modes + Play/Pause + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#0B111A] p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setMode('explore')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'explore'
                      ? 'bg-[#007229] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>استكشاف المكونات</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('airflow');
                    setExplodeAmount(0);
                    setIsPlaying(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'airflow'
                      ? 'bg-[#0284C7] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Wind className="h-3.5 w-3.5" />
                  <span>تدفق الهواء والرفع</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('propulsion');
                    setExplodeAmount(0);
                    setIsPlaying(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'propulsion'
                      ? 'bg-[#007229] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Fan className="h-3.5 w-3.5" />
                  <span>مبادئ المحرك والدفع</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{isPlaying ? 'إيقاف الحركة' : 'تشغيل الحركة'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إعادة ضبط المنظور</span>
                </button>
              </div>
            </div>

            {/* Row 2: Dynamic Sliders depending on Mode */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-slate-800 pt-3">
              {mode === 'explore' && (
                <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">نسبة التفكيك الهندسي للمكونات</span>
                    <span className="font-mono-tech text-slate-200 tabular-nums">
                      {Math.round(explodeAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeAmount}
                    onChange={(e) => setExplodeAmount(parseFloat(e.target.value))}
                    className="h-2 w-full accent-[#008B3D] cursor-pointer"
                  />
                </label>
              )}

              {mode === 'airflow' && (
                <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">زاوية المواجهة (Angle of Attack)</span>
                    <span className="font-mono-tech text-sky-300 tabular-nums">
                      {angleOfAttackDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-2}
                    max={14}
                    step={1}
                    value={angleOfAttackDeg}
                    onChange={(e) => setAngleOfAttackDeg(parseInt(e.target.value, 10))}
                    className="h-2 w-full accent-sky-500 cursor-pointer"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">مستوى دفع المحركين (Throttle)</span>
                  <span className="font-mono-tech text-emerald-300 tabular-nums">
                    {throttlePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={1}
                  value={throttlePct}
                  onChange={(e) => setThrottlePct(parseInt(e.target.value, 10))}
                  className="h-2 w-full accent-[#008B3D] cursor-pointer"
                />
              </label>

              {mode === 'airflow' && (
                <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-emerald-300">
                    سهم أخضر: قوة الرفع (Lift)
                  </div>
                  <div className="rounded-lg border border-sky-500/30 bg-sky-950/30 px-3 py-2 text-sky-300">
                    سهم أزرق: قوة الدفع (Thrust)
                  </div>
                  <div className="rounded-lg border border-red-500/30 bg-red-950/30 px-3 py-2 text-red-300">
                    سهم أحمر: السحب الهوائي (Drag)
                  </div>
                  <div className="rounded-lg border border-slate-600/40 bg-slate-800/50 px-3 py-2 text-slate-200">
                    سهم أبيض: قوة الوزن (Weight)
                  </div>
                </div>
              )}
            </div>

            {/* Row 3: Camera Presets */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                <Compass className="h-3.5 w-3.5" />
                <span>زوايا الكاميرا:</span>
              </span>
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetId) => (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => {
                    setCameraPreset(presetId);
                    setCameraTrigger((n) => n + 1);
                  }}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    cameraPreset === presetId
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {CAMERA_PRESETS[presetId].label}
                </button>
              ))}
            </div>
          </div>

          {/* Transparency & Accuracy Notice */}
          <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#131C29]/70 p-4 text-xs leading-relaxed text-slate-300">
            <Info className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
            <p>
              <strong>ملاحظة الدقة العلمية:</strong> هذا النموذج ثلاثي الأبعاد هو تمثيل تعليمي مبسّط
              وأصلي صُمّم لشرح الهندسة الهوائية ومبادئ الدفع والاستقرار، ولا يمثل مخططاً هندسياً
              مطابقاً أو تشغيلياً للطائرة الحقيقية. يتم الفصل بوضوح داخل المختبر بين المواصفات العامة
              المعلنة والشرح الفيزيائي العام.
            </p>
          </div>
        </div>

        {/* Left/Secondary Deck in RTL: Component Selector & Arabic Scientific Explanation */}
        <aside className="lg:col-span-4 min-w-0 space-y-4">
          {/* Interactive Component Picker */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
            <h2 className="font-display text-base font-bold text-white">
              اختر مكوناً تعليمياً للاستكشاف
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              انقر على الجزء في النموذج ثلاثي الأبعاد أو اختره من القائمة أدناه:
            </p>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
              {AIRCRAFT_PARTS_LIST.map((part, idx) => {
                const isSelected = selectedPart === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedPart(part.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-right text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#008B3D] bg-[#007229]/20 text-white font-semibold'
                        : 'border-slate-800 bg-[#0B111A]/60 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span className="truncate">
                      {idx + 1}. {part.nameAr}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0 mr-2">
                      {part.category}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Component Detailed Arabic Explanation */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{activePartInfo.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tech">{activePartInfo.nameEn}</span>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold text-white">
                {activePartInfo.nameAr}
              </h3>
            </div>

            <div className="space-y-3 text-sm leading-relaxed">
              <div className="rounded-lg border border-slate-700/80 bg-[#0B111A]/80 p-3.5">
                <div className="text-xs font-bold text-emerald-400 mb-1">
                  معلومات عامة منشورة وموثقة
                </div>
                <p className="text-slate-200 text-xs sm:text-sm leading-relaxed">
                  {activePartInfo.confirmedFact}
                </p>
              </div>

              <div className="rounded-lg border border-slate-700/80 bg-[#0B111A]/80 p-3.5">
                <div className="text-xs font-bold text-sky-400 mb-1">
                  الشرح العلمي والهندسي العام
                </div>
                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                  {activePartInfo.scientificPrinciple}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-200 mb-2">الوظائف الهندسية الرئيسية:</h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300 list-disc pr-4">
                {activePartInfo.keyFunctions.map((fn, i) => (
                  <li key={i}>{fn}</li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onOpenLessonForPart(PART_TO_LESSON_MAP[activePartInfo.id])}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors cursor-pointer"
            >
              ادرس الفصل العلمي المرتبط بهذا المكون
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
};
