import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Pause, Play, Radio, ShieldCheck } from 'lucide-react';

interface LessonDiagramProps {
  lessonId: number;
}

export const LessonDiagram: React.FC<LessonDiagramProps> = ({ lessonId }) => {
  const [animating, setAnimating] = useState(true);
  // Chapter 1 state
  const [uavTier, setUavTier] = useState<'multi' | 'male' | 'hale'>('hale');
  // Chapter 2 state
  const [blueprintView, setBlueprintView] = useState<'top' | 'side'>('top');
  // Chapter 3 state
  const [layerFocus, setLayerFocus] = useState<'skin' | 'spar' | 'winglet'>('spar');
  // Chapter 4 state
  const [aoa, setAoa] = useState(6);
  // Chapter 5 state
  const [throttle, setThrottle] = useState(70);
  // Chapter 6 state
  const [sensorMode, setSensorMode] = useState<'eo' | 'ir' | 'radar'>('ir');
  // Chapter 7 state
  const [gustForce, setGustForce] = useState(4);
  // Chapter 8 state
  const [linkMode, setLinkMode] = useState<'los' | 'satcom'>('satcom');
  // Chapter 9 state
  const [rthActive, setRthActive] = useState(false);
  // Chapter 10 state
  const [checkedItems, setCheckedItems] = useState<number[]>([0, 1]);

  const toggleCheck = (idx: number) => {
    setCheckedItems((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  // Calculations for Chapter 4
  const isStall = aoa > 14;
  const liftValue = isStall
    ? Math.max(25, 92 - (aoa - 14) * 16)
    : Math.min(96, Math.max(12, Math.round((aoa + 3) * 5.4)));
  const dragValue = Math.min(98, Math.round(12 + Math.pow(Math.max(0, aoa + 2), 1.45) * 1.4));

  return (
    <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <span className="text-xs font-semibold text-emerald-400">رسم توضيحي تفاعلي متحرك</span>
          <h3 className="font-display text-base font-bold text-white">
            {lessonId === 1 && 'مقارنة ارتفاع وزمن بقاء فئات الطائرات المسيّرة'}
            {lessonId === 2 && 'المخطط الهندسي للأبعاد المنشورة (20م × 12.2م)'}
            {lessonId === 3 && 'توزيع الإجهاد البنيوي وطبقات المواد المركبة'}
            {lessonId === 4 && 'مختبر المقطع الجناحي وقانون برنولي وزاوية المواجهة'}
            {lessonId === 5 && 'مراحل دورة المحرك التوربيني المروحي (Brayton Cycle)'}
            {lessonId === 6 && 'مقارنة عمل المستشعرات: البصري والحراري والراداري'}
            {lessonId === 7 && 'حلقة التحكم الآلي والاستقرار ثلاثي التكرار (PID)'}
            {lessonId === 8 && 'مقارنة مدى اتصال خط البصر (LOS) مع الأقمار الصناعية (SATCOM)'}
            {lessonId === 9 && 'نطاق السياج الجغرافي والعودة الآمنة للطيران المدني'}
            {lessonId === 10 && 'لوحة التحقق الهندسي قبل الإقلاع (Pre-Flight Matrix)'}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setAnimating((a) => !a)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
        >
          {animating ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{animating ? 'إيقاف الحركة' : 'تشغيل الحركة'}</span>
        </button>
      </div>

      {/* CHAPTER 1 DIAGRAM */}
      {lessonId === 1 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'multi' as const, label: 'متعددة المراوح (منخفض)' },
              { id: 'male' as const, label: 'تحمل طويل متوسط (MALE)' },
              { id: 'hale' as const, label: 'تحمل طويل شاهق (HALE)' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setUavTier(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  uavTier === t.id ? 'bg-[#007229] text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <svg viewBox="0 0 640 240" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <defs>
              <linearGradient id="skyGrad1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#09152B" />
                <stop offset="100%" stopColor="#132238" />
              </linearGradient>
            </defs>
            <rect width="640" height="240" fill="url(#skyGrad1)" />
            {/* Altitude Bands */}
            <line x1="60" y1="50" x2="620" y2="50" stroke="#1E3A5F" strokeDasharray="4 4" />
            <text x="595" y="42" fill="#94A3B8" fontSize="11" textAnchor="end">40,000 قدم (HALE)</text>
            <line x1="60" y1="115" x2="620" y2="115" stroke="#1E3A5F" strokeDasharray="4 4" />
            <text x="595" y="107" fill="#94A3B8" fontSize="11" textAnchor="end">20,000 قدم (MALE)</text>
            <line x1="60" y1="185" x2="620" y2="185" stroke="#1E3A5F" strokeDasharray="4 4" />
            <text x="595" y="177" fill="#94A3B8" fontSize="11" textAnchor="end">1,500 قدم (منخفض)</text>
            <rect x="0" y="212" width="640" height="28" fill="#0F172A" />

            {/* Animated Aircraft Icon */}
            <g
              transform={`translate(${uavTier === 'hale' ? 240 : uavTier === 'male' ? 260 : 280}, ${
                uavTier === 'hale' ? 50 : uavTier === 'male' ? 115 : 182
              })`}
            >
              {animating && (
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values={
                    uavTier === 'hale'
                      ? '160 50; 440 46; 160 50'
                      : uavTier === 'male'
                      ? '160 115; 420 118; 160 115'
                      : '200 182; 380 176; 200 182'
                  }
                  dur="6s"
                  repeatCount="indefinite"
                />
              )}
              <path d="M-26 0 L26 0 L8 -8 L-8 -8 Z" fill="#10B981" />
              <circle cx="0" cy="0" r="16" fill="none" stroke="#38BDF8" strokeOpacity="0.45" />
            </g>
          </svg>
          <p className="text-xs text-slate-300 leading-relaxed">
            {uavTier === 'hale' &&
              'فئة الارتفاع الشاهق والتحمل الطويل (HALE): تحلق في طبقات جوية مرتفعة أقل اضطراباً ولفترات قد تتجاوز 24 ساعة بفضل الأجنحة العريضة.'}
            {uavTier === 'male' &&
              'فئة الارتفاع المتوسط (MALE): توازن بين حمولة المستشعرات والمدى المتوسط لتطبيقات المسح الجوي والمراقبة المدنية.'}
            {uavTier === 'hale' || uavTier === 'male'
              ? ''
              : 'المسيّرات متعددة المراوح: مناسبة للتحويم العمودي والتصوير القريب، لكنها محدودة الزمن والارتفاع مقارنة بذوات الأجنحة الثابتة.'}
          </p>
        </div>
      )}

      {/* CHAPTER 2 DIAGRAM */}
      {lessonId === 2 && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setBlueprintView('top')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                blueprintView === 'top' ? 'bg-[#007229] text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              المسقط العلوي (باع الجناح 20م)
            </button>
            <button
              type="button"
              onClick={() => setBlueprintView('side')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                blueprintView === 'side' ? 'bg-[#007229] text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              المسقط الجانبي (الطول 12.2م × الارتفاع 4.1م)
            </button>
          </div>

          <svg viewBox="0 0 640 240" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <pattern id="grid2" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#162234" strokeWidth="1" />
            </pattern>
            <rect width="640" height="240" fill="url(#grid2)" />

            {blueprintView === 'top' ? (
              <g transform="translate(320 120)">
                {/* Wingspan dimension arrow */}
                <line x1="-220" y1="-84" x2="220" y2="-84" stroke="#38BDF8" strokeWidth="1.5" />
                <text x="0" y="-92" fill="#7DD3FC" fontSize="12" textAnchor="middle">
                  باع الجناح المعلن ≈ 20 متراً
                </text>
                {/* Fuselage + Wing silhouette */}
                <path
                  d="M0 -58 L10 -22 L220 4 L220 20 L12 12 L8 52 L48 64 L48 76 L0 66 L-48 76 L-48 64 L-8 52 L-12 12 L-220 20 L-220 4 L-10 -22 Z"
                  fill="#1E293B"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                />
                {/* Twin props */}
                <rect x="-78" y="-14" width="14" height="28" rx="3" fill="#008B3D" />
                <rect x="64" y="-14" width="14" height="28" rx="3" fill="#008B3D" />
                {animating && (
                  <g>
                    <line x1="-88" y1="-16" x2="-54" y2="-16" stroke="#34D399" strokeWidth="2.5">
                      <animate attributeName="opacity" values="0.3;1;0.3" dur="0.4s" repeatCount="indefinite" />
                    </line>
                    <line x1="54" y1="-16" x2="88" y2="-16" stroke="#34D399" strokeWidth="2.5">
                      <animate attributeName="opacity" values="0.3;1;0.3" dur="0.4s" repeatCount="indefinite" />
                    </line>
                  </g>
                )}
              </g>
            ) : (
              <g transform="translate(320 130)">
                <line x1="-180" y1="68" x2="180" y2="68" stroke="#38BDF8" strokeWidth="1.5" />
                <text x="0" y="84" fill="#7DD3FC" fontSize="12" textAnchor="middle">
                  الطول المعلن ≈ 12.2 متراً · الارتفاع ≈ 4.1 أمتار
                </text>
                <path
                  d="M175 10 C130 -6, 60 -12, 20 -12 C10 -26, -45 -26, -60 -10 L-145 -8 L-172 -58 L-150 -58 L-125 -8 L-165 4 L120 16 Z"
                  fill="#1E293B"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                />
                <circle cx="85" cy="24" r="10" fill="#0F172A" stroke="#008B3D" strokeWidth="2" />
                <circle cx="-40" cy="36" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="2" />
                <circle cx="55" cy="36" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="2" />
              </g>
            )}
          </svg>
        </div>
      )}

      {/* CHAPTER 3 DIAGRAM */}
      {lessonId === 3 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'spar' as const, label: 'العارضة الرئيسية (Main Spar)' },
              { id: 'skin' as const, label: 'الغلاف المركب (Composite Skin)' },
              { id: 'winglet' as const, label: 'طرف الجناح المنحني (Winglet)' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayerFocus(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  layerFocus === item.id ? 'bg-[#007229] text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <svg viewBox="0 0 640 220" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="220" fill="#0B111A" />
            {/* Wing Structural Cross Beam */}
            <path
              d="M90 130 L530 112 L560 72 L572 75 L540 128 L90 155 Z"
              fill={layerFocus === 'skin' ? '#1E3A5F' : '#162234'}
              stroke={layerFocus === 'skin' ? '#38BDF8' : '#475569'}
              strokeWidth="2"
            />
            {/* Internal Ribs */}
            {[150, 220, 290, 360, 430, 490].map((x, idx) => (
              <line
                key={idx}
                x1={x}
                y1={128 - idx * 2}
                x2={x}
                y2={152 - idx * 3}
                stroke="#64748B"
                strokeWidth="3"
              />
            ))}
            {/* Main Spar */}
            <line
              x1="92"
              y1="142"
              x2="532"
              y2="120"
              stroke={layerFocus === 'spar' ? '#10B981' : '#94A3B8'}
              strokeWidth={layerFocus === 'spar' ? 7 : 4}
            />
            {/* Winglet */}
            <path
              d="M530 112 L560 72 L572 75 L540 128 Z"
              fill={layerFocus === 'winglet' ? '#10B981' : '#334155'}
            />
            {/* Lift Load Arrows upward along span */}
            {[140, 220, 300, 380, 460].map((x, idx) => (
              <g key={idx} transform={`translate(${x}, ${115 - idx * 3})`}>
                <line x1="0" y1="0" x2="0" y2={-38 + idx * 5} stroke="#38BDF8" strokeWidth="2">
                  {animating && (
                    <animate
                      attributeName="y2"
                      values={`${-30 + idx * 4};${-44 + idx * 4};${-30 + idx * 4}`}
                      dur="2.4s"
                      repeatCount="indefinite"
                    />
                  )}
                </line>
                <polygon points="0,-42 -4,-34 4,-34" fill="#38BDF8" />
              </g>
            ))}
            <text x="320" y="196" fill="#CBD5E1" fontSize="12" textAnchor="middle">
              تتركز أعلى قوى الانحناء عند جذر الجناح وتنخفض تدريجياً نحو الطرف المنحني
            </text>
          </svg>
        </div>
      )}

      {/* CHAPTER 4 DIAGRAM (Interactive Airfoil & AoA) */}
      {lessonId === 4 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>زاوية المواجهة (Angle of Attack)</span>
                <span className="font-mono-tech text-sky-300 font-semibold">{aoa}°</span>
              </div>
              <input
                type="range"
                min={-2}
                max={18}
                step={1}
                value={aoa}
                onChange={(e) => setAoa(parseInt(e.target.value, 10))}
                className="h-2 w-full accent-sky-500 cursor-pointer"
              />
            </label>
            <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-xs">
              <span className={isStall ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                {isStall ? 'تحذير: انهيار هوائي (Stall)' : 'تدفق مستقر (الرفع فعّال)'}
              </span>
              {isStall ? (
                <AlertTriangle className="h-4 w-4 text-red-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
            </div>
          </div>

          <svg viewBox="0 0 640 220" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="220" fill="#0B111A" />
            {/* Airfoil rotated by -aoa */}
            <g transform={`translate(320 115) rotate(${-aoa})`}>
              <path
                d="M-110 8 C-70 -26, 30 -24, 115 2 C40 16, -60 18, -110 8 Z"
                fill="#CBD5E1"
                stroke="#38BDF8"
                strokeWidth="2"
              />
            </g>
            {/* Streamlines */}
            {[-40, -16, 18, 44].map((offsetY, i) => (
              <path
                key={i}
                d={
                  isStall && offsetY < 0
                    ? `M40 ${115 + offsetY} Q250 ${90 + offsetY - aoa * 1.4} 380 ${70 + offsetY} T600 ${80 + offsetY}`
                    : `M40 ${115 + offsetY} Q310 ${115 + offsetY - (offsetY < 0 ? 22 + aoa : -6)} 600 ${
                        115 + offsetY + aoa * 0.8
                      }`
                }
                fill="none"
                stroke={isStall && offsetY < 0 ? '#EF4444' : '#38BDF8'}
                strokeWidth="2"
                strokeDasharray="8 6"
              >
                {animating && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="28"
                    to="0"
                    dur={offsetY < 0 ? '0.6s' : '0.95s'}
                    repeatCount="indefinite"
                  />
                )}
              </path>
            ))}
            <text x="16" y="24" fill="#94A3B8" fontSize="11">
              الرفع: {liftValue}% · السحب: {dragValue}%
            </text>
          </svg>
        </div>
      )}

      {/* CHAPTER 5 DIAGRAM (Turboprop Cycle) */}
      {lessonId === 5 && (
        <div className="space-y-4">
          <label className="flex flex-col gap-1.5 text-xs text-slate-300 max-w-md">
            <div className="flex justify-between">
              <span>قدرة الخانق (Throttle)</span>
              <span className="font-mono-tech text-emerald-300 font-semibold">{throttle}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={throttle}
              onChange={(e) => setThrottle(parseInt(e.target.value, 10))}
              className="h-2 w-full accent-[#008B3D] cursor-pointer"
            />
          </label>

          <svg viewBox="0 0 640 210" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="210" fill="#0B111A" />
            {/* 5-Blade Propeller */}
            <line x1="120" y1="35" x2="120" y2="175" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
            <polygon points="95,105 125,92 125,118" fill="#E2E8F0" />
            {/* Gearbox */}
            <rect x="132" y="92" width="44" height="26" rx="4" fill="#475569" />
            {/* Compressor */}
            <polygon points="182,88 265,78 265,132 182,122" fill="#1E3A5F" stroke="#38BDF8" />
            {/* Combustion */}
            <rect x="272" y="76" width="105" height="58" rx="8" fill="#7F1D1D" stroke="#F97316" />
            {/* Turbine */}
            <polygon points="384,78 465,86 465,124 384,132" fill="#334155" stroke="#10B981" />
            {/* Exhaust */}
            <polygon points="468,90 540,98 540,112 468,120" fill="#1E293B" />

            {/* Animated Flow */}
            <line x1="30" y1="70" x2="590" y2="70" stroke="#38BDF8" strokeWidth="2" strokeDasharray="10 8">
              {animating && (
                <animate
                  attributeName="stroke-dashoffset"
                  from="36"
                  to="0"
                  dur={`${Math.max(0.25, 1.1 - throttle / 120)}s`}
                  repeatCount="indefinite"
                />
              )}
            </line>
            <text x="154" y="160" fill="#94A3B8" fontSize="11" textAnchor="middle">تروس</text>
            <text x="224" y="160" fill="#7DD3FC" fontSize="11" textAnchor="middle">ضاغط الهواء</text>
            <text x="324" y="160" fill="#FDBA74" fontSize="11" textAnchor="middle">غرفة الاحتراق</text>
            <text x="424" y="160" fill="#6EE7B7" fontSize="11" textAnchor="middle">التوربين</text>
            <text x="515" y="160" fill="#CBD5E1" fontSize="11" textAnchor="middle">العادم</text>
          </svg>
        </div>
      )}

      {/* CHAPTER 6 DIAGRAM (Sensors) */}
      {lessonId === 6 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'eo' as const, label: 'بصري نهاري (EO)' },
              { id: 'ir' as const, label: 'حراري تحت الأحمر (IR)' },
              { id: 'radar' as const, label: 'موجات رادارية (Radar)' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSensorMode(m.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  sensorMode === m.id ? 'bg-[#0284C7] text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <svg viewBox="0 0 640 210" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="210" fill={sensorMode === 'ir' ? '#130D24' : '#0B111A'} />
            <circle cx="320" cy="34" r="18" fill="#1E293B" stroke="#94A3B8" strokeWidth="2" />
            <polygon
              points="320,52 150,185 490,185"
              fill={
                sensorMode === 'eo'
                  ? 'rgba(56, 189, 248, 0.16)'
                  : sensorMode === 'ir'
                  ? 'rgba(249, 115, 22, 0.18)'
                  : 'rgba(16, 185, 129, 0.16)'
              }
            />
            {animating && (
              <line x1="320" y1="52" x2="320" y2="185" stroke="#F8FAFC" strokeWidth="1.5" strokeDasharray="5 5">
                <animate attributeName="x2" values="170;470;170" dur="3.5s" repeatCount="indefinite" />
              </line>
            )}
            <rect x="0" y="185" width="640" height="25" fill="#0F172A" />
            <text x="320" y="201" fill="#CBD5E1" fontSize="11" textAnchor="middle">
              {sensorMode === 'eo' && 'الضوء المرئي: دقة تفاصيل عالية في الإضاءة النهارية الصافية'}
              {sensorMode === 'ir' && 'الأشعة تحت الحمراء: تكشف الفوارق الحرارية ليلاً وعبر الدخان الخفيف'}
              {sensorMode === 'radar' && 'الرادار: يرسل موجات كهرومغناطيسية تخترق السحب وتقيس المسافات بدقة'}
            </text>
          </svg>
        </div>
      )}

      {/* CHAPTER 7 DIAGRAM (PID & Stability) */}
      {lessonId === 7 && (
        <div className="space-y-4">
          <label className="flex flex-col gap-1.5 text-xs text-slate-300 max-w-md">
            <div className="flex justify-between">
              <span>شدة الاضطراب الهوائي التجريبي</span>
              <span className="font-mono-tech text-sky-300">{gustForce} درجات</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              value={gustForce}
              onChange={(e) => setGustForce(parseInt(e.target.value, 10))}
              className="h-2 w-full accent-sky-500 cursor-pointer"
            />
          </label>

          <svg viewBox="0 0 640 200" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="200" fill="#0B111A" />
            {/* 3 Triple-Redundant Computers */}
            {[80, 100, 120].map((y, idx) => (
              <g key={idx}>
                <rect x="460" y={y - 18} width="130" height="22" rx="4" fill="#131C29" stroke="#008B3D" />
                <text x="525" y={y - 3} fill="#E2E8F0" fontSize="10" textAnchor="middle">
                  حاسوب طيران #{idx + 1}
                </text>
              </g>
            ))}
            <rect x="275" y="72" width="135" height="52" rx="8" fill="#1E293B" stroke="#38BDF8" />
            <text x="342" y="95" fill="#FFFFFF" fontSize="11" textAnchor="middle">وحدة التصويت والموازنة</text>
            <text x="342" y="113" fill="#7DD3FC" fontSize="10" textAnchor="middle">
              زاوية التصحيح: {(gustForce * 0.85).toFixed(1)}°
            </text>

            <rect x="65" y="72" width="150" height="52" rx="8" fill="#131C29" stroke="#F59E0B" />
            <text x="140" y="95" fill="#FFFFFF" fontSize="11" textAnchor="middle">أسطح التحكم الهوائية</text>
            <text x="140" y="113" fill="#FCD34D" fontSize="10" textAnchor="middle">استعادة التوازن الفوري</text>

            <line x1="460" y1="98" x2="410" y2="98" stroke="#10B981" strokeWidth="2" />
            <line x1="275" y1="98" x2="215" y2="98" stroke="#38BDF8" strokeWidth="2" />
            <path d="M140 124 L140 165 L525 165 L525 124" fill="none" stroke="#64748B" strokeDasharray="5 5" />
            <text x="330" y="182" fill="#94A3B8" fontSize="11" textAnchor="middle">
              تغذية راجعة مستمرة من مستشعرات الـ IMU (أكثر من 100 مرة في الثانية)
            </text>
          </svg>
        </div>
      )}

      {/* CHAPTER 8 DIAGRAM (LOS vs SATCOM) */}
      {lessonId === 8 && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setLinkMode('los')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                linkMode === 'los' ? 'bg-[#0284C7] text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>اتصال مباشر (LOS)</span>
            </button>
            <button
              type="button"
              onClick={() => setLinkMode('satcom')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                linkMode === 'satcom' ? 'bg-[#007229] text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <span>اتصال فضائي (SATCOM BLOS)</span>
            </button>
          </div>

          <svg viewBox="0 0 640 220" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="220" fill="#0B111A" />
            {/* Curved Earth Horizon */}
            <path d="M0 190 Q320 135 640 190 L640 220 L0 220 Z" fill="#132238" />
            {/* Ground Station */}
            <rect x="65" y="155" width="28" height="20" fill="#94A3B8" />
            <text x="79" y="196" fill="#CBD5E1" fontSize="10" textAnchor="middle">محطة أرضية</text>
            {/* Satellite */}
            <rect x="305" y="22" width="32" height="14" rx="3" fill="#38BDF8" />
            <text x="321" y="16" fill="#7DD3FC" fontSize="10" textAnchor="middle">قمر صناعي</text>
            {/* Aircraft */}
            <path d="M520 96 L565 96 L548 88 L532 88 Z" fill="#10B981" />
            <text x="542" y="114" fill="#6EE7B7" fontSize="10" textAnchor="middle">الطائرة</text>

            {linkMode === 'los' ? (
              <>
                <line x1="85" y1="158" x2="310" y2="152" stroke="#EF4444" strokeWidth="2" strokeDasharray="6 4" />
                <text x="320" y="132" fill="#FCA5A5" fontSize="11" textAnchor="middle">
                  انحناء الأرض والتضاريس يعترضان الإشارة الأرضية المباشرة
                </text>
              </>
            ) : (
              <>
                <line x1="85" y1="158" x2="315" y2="36" stroke="#10B981" strokeWidth="2" strokeDasharray="6 4">
                  {animating && (
                    <animate attributeName="stroke-dashoffset" from="20" to="0" dur="1s" repeatCount="indefinite" />
                  )}
                </line>
                <line x1="328" y1="36" x2="538" y2="92" stroke="#38BDF8" strokeWidth="2" strokeDasharray="6 4">
                  {animating && (
                    <animate attributeName="stroke-dashoffset" from="20" to="0" dur="1s" repeatCount="indefinite" />
                  )}
                </line>
                <text x="320" y="210" fill="#6EE7B7" fontSize="11" textAnchor="middle">
                  قبة الـ SATCOM تربط الطائرة بالمحطة الأرضية عبر المدار خارج خط البصر
                </text>
              </>
            )}
          </svg>
        </div>
      )}

      {/* CHAPTER 9 DIAGRAM (Civil Geofence) */}
      {lessonId === 9 && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setRthActive((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              rthActive ? 'bg-amber-600 text-white' : 'bg-[#007229] text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{rthActive ? 'إلغاء نمط العودة الآمنة' : 'محاكاة تفعيل العودة الآمنة (RTH)'}</span>
          </button>

          <svg viewBox="0 0 640 210" className="w-full rounded-lg bg-[#0B111A] border border-slate-800">
            <rect width="640" height="210" fill="#0B111A" />
            <rect
              x="95"
              y="28"
              width="450"
              height="154"
              rx="18"
              fill="rgba(0, 139, 61, 0.08)"
              stroke="#008B3D"
              strokeWidth="2"
              strokeDasharray="8 5"
            />
            <text x="320" y="48" fill="#6EE7B7" fontSize="11" textAnchor="middle">
              السياج الجغرافي المدني المصرح به (Geofence Boundary)
            </text>
            <circle cx="145" cy="145" r="10" fill="#38BDF8" />
            <text x="145" y="170" fill="#7DD3FC" fontSize="10" textAnchor="middle">نقطة الإقلاع</text>
            <path
              d={rthActive ? 'M430 92 L145 145' : 'M200 110 C280 65, 380 65, 440 110 C380 150, 280 150, 200 110'}
              fill="none"
              stroke={rthActive ? '#F59E0B' : '#38BDF8'}
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <circle cx={rthActive ? 290 : 320} cy={rthActive ? 118 : 80} r="7" fill="#F8FAFC">
              {animating && !rthActive && (
                <animate attributeName="cx" values="210;430;210" dur="4s" repeatCount="indefinite" />
              )}
            </circle>
          </svg>
        </div>
      )}

      {/* CHAPTER 10 DIAGRAM (Pre-flight Checklist Matrix) */}
      {lessonId === 10 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              'فحص سلامة الهيكل المركب والأجنحة',
              'اختبار حرية حركة أسطح التحكم الثلاثة',
              'معايرة وحدة القصور الذاتي (IMU) والبوصلة',
              'التحقق من التوافق الكهرومغناطيسي ورابط البيانات',
              'فحص منظومة الدفع والوقود والعجلات',
              'التحقق من السياج الجغرافي وحالة الطقس',
            ].map((label, idx) => {
              const checked = checkedItems.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleCheck(idx)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-right text-xs transition-colors cursor-pointer ${
                    checked
                      ? 'border-emerald-500/60 bg-emerald-950/30 text-emerald-200'
                      : 'border-slate-700 bg-[#0B111A] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-bold shrink-0 mr-2">
                    {checked ? 'جاهز ✓' : 'افحص'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-xs text-slate-300">
            تم التحقق من{' '}
            <span className="font-mono-tech font-bold text-emerald-400">
              {checkedItems.length} / 6
            </span>{' '}
            نقاط سلامة هندسية قبل الإقلاع.
          </div>
        </div>
      )}
    </div>
  );
};
