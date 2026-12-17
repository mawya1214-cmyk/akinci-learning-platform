import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  LogIn,
  Plane,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Star,
  UserCheck,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { ALL_LESSONS } from '../data/lessons';
import { SimulatorScenarioId, StudentProgressState } from '../types/curriculum';
import { downloadCanvasAsPdf } from '../utils/pdfExport';
import { SIMULATOR_SCENARIOS } from './CivilianSimulatorView';
import { PlatformEmblem } from './PlatformEmblem';

interface CertificateViewProps {
  progress: StudentProgressState;
  onUpdateStudentName: (name: string) => void;
  onUpdateDeveloperAvatar: (dataUrl: string | null) => void;
  onOpenLesson: (lessonId: number) => void;
  onGoToSimulator: () => void;
  onGoToVerify: (certId?: string) => void;
  onResetProgress: () => void;
}

const REQUIRED_SCENARIOS: SimulatorScenarioId[] = [
  'takeoff',
  'cruise',
  'turn',
  'fault_rtl',
  'landing',
];

export const CertificateView: React.FC<CertificateViewProps> = ({
  progress,
  onUpdateStudentName,
  onUpdateDeveloperAvatar,
  onOpenLesson,
  onGoToSimulator,
  onGoToVerify,
  onResetProgress,
}) => {
  const { user, userProfile, certificateRecord, openAuthModal } = useFirebase();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const stats = useMemo(() => {
    let completedChapters = 0;
    let totalQuizPoints = 0;
    let submittedQuizzes = 0;
    let totalStepsDone = 0;
    let totalStepsAll = 0;

    ALL_LESSONS.forEach((lesson) => {
      totalStepsAll += lesson.steps.length;
      const cp = progress.chapters[lesson.id];
      if (!cp) return;
      totalStepsDone += cp.completedStepIds.length;
      if (cp.quizSubmitted && cp.quizScore !== null) {
        submittedQuizzes += 1;
        totalQuizPoints += cp.quizScore;
        if (cp.quizScore >= 60) {
          completedChapters += 1;
        }
      }
    });

    const scenarioScores = REQUIRED_SCENARIOS.map(
      (id) => progress.simulatorScenarios?.[id] ?? 0
    );
    const passedScenariosCount = scenarioScores.filter((s) => s >= 80).length;
    const completedScenariosCount = scenarioScores.filter((s) => s > 0).length;
    const simulatorAvgScore =
      completedScenariosCount > 0
        ? Math.round(
            scenarioScores.reduce((acc, s) => acc + s, 0) / REQUIRED_SCENARIOS.length
          )
        : 0;

    const ch10 = progress.chapters[10];
    const finalExamScore = ch10?.quizSubmitted ? (ch10.quizScore ?? null) : null;
    const finalExamPassed = Boolean(ch10?.quizSubmitted && (ch10.quizScore ?? 0) >= 60);

    const allScenariosPassed = passedScenariosCount === REQUIRED_SCENARIOS.length;
    const allRequirementsMet = allScenariosPassed && simulatorAvgScore >= 80 && finalExamPassed;
    const certificateUnlocked =
      allRequirementsMet && Boolean(user && userProfile && certificateRecord);

    const overallPct = Math.round(
      ((completedChapters / ALL_LESSONS.length) * 0.5 +
        (totalStepsAll > 0 ? totalStepsDone / totalStepsAll : 0) * 0.15 +
        (passedScenariosCount / REQUIRED_SCENARIOS.length) * 0.35) *
        100
    );

    const avgScore = submittedQuizzes > 0 ? Math.round(totalQuizPoints / submittedQuizzes) : 0;

    return {
      completedChapters,
      submittedQuizzes,
      avgScore,
      totalStepsDone,
      totalStepsAll,
      passedScenariosCount,
      completedScenariosCount,
      simulatorAvgScore,
      finalExamScore,
      finalExamPassed,
      allScenariosPassed,
      allRequirementsMet,
      certificateUnlocked,
      overallPct: Math.min(100, overallPct),
    };
  }, [progress, user, userProfile, certificateRecord]);

  const studentDisplayName =
    certificateRecord?.studentName ||
    userProfile?.fullName ||
    progress.studentName.trim() ||
    'الطالب / المتدرب الطموح';

  const activeCertId = certificateRecord?.certId || userProfile?.certificateId || '';

  // Generate QR code image encoding the public verification URL
  useEffect(() => {
    if (!activeCertId || typeof window === 'undefined') {
      setQrDataUrl(null);
      return;
    }
    const verifyUrl = `${window.location.origin}${import.meta.env.BASE_URL}?verify=${encodeURIComponent(activeCertId)}`;
    QRCode.toDataURL(verifyUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0B111A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [activeCertId]);

  const renderCertificateCanvas = async (): Promise<HTMLCanvasElement | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1130;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#0B111A';
    ctx.fillRect(0, 0, 1600, 1130);

    ctx.fillStyle = '#131C29';
    ctx.fillRect(50, 50, 1500, 1030);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(65, 65, 1470, 1000);

    ctx.strokeStyle = '#007229';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(82, 128, 1436, 920);

    // Sudan Flag Top Accent Bar
    ctx.fillStyle = '#D21034';
    ctx.fillRect(65, 65, 1470, 16);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(65, 81, 1470, 16);
    ctx.fillStyle = '#070A0F';
    ctx.fillRect(65, 97, 1470, 16);
    ctx.fillStyle = '#007229';
    ctx.beginPath();
    ctx.moveTo(1535, 65);
    ctx.lineTo(1375, 89);
    ctx.lineTo(1535, 113);
    ctx.closePath();
    ctx.fill();

    // Authority Emblem + Title
    ctx.fillStyle = '#007229';
    ctx.beginPath();
    ctx.arc(800, 195, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px Cairo, sans-serif';
    ctx.fillText('SYEA', 800, 202);

    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 26px Cairo, sans-serif';
    ctx.fillText('الهيئة السودانية لتمكين الشباب', 800, 265);

    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 26px Cairo, sans-serif';
    ctx.fillText('منصة شباب السودان التقنية', 800, 305);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 52px Cairo, sans-serif';
    ctx.fillText('شهادة اجتياز محاكاة الطيران التفاعلية', 800, 385);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '26px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('تشهد المنصة والهيئة بأن المتدرب / الطالب:', 800, 455);

    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 54px Cairo, sans-serif';
    ctx.fillText(studentDisplayName, 800, 535);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '27px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(
      'قد أتم بنجاح جميع سيناريوهات التدريب الخمسة في مختبر بيرقدار أقنجي التفاعلي',
      800,
      615
    );
    ctx.fillText(
      `بنسبة تقييم محاكاة ${certificateRecord?.scorePct ?? stats.simulatorAvgScore}% (اجتياز 5/5 مهام ≥80%) وإنجاز كلي ${stats.overallPct}%`,
      800,
      665
    );

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '24px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(
      `رقم الشهادة الموثق: ${activeCertId}   ·   متوسط الاختبارات: ${stats.avgScore}%`,
      800,
      735
    );

    const dateStr =
      certificateRecord?.issuedDateLabel ||
      new Date().toLocaleDateString('ar-SD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

    ctx.fillStyle = '#94A3B8';
    ctx.font = '22px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(`تاريخ الإصدار: ${dateStr}`, 410, 870);
    ctx.fillText('مطور المنصة: معاوية إسماعيل إبراهيم', 1190, 870);

    // Draw QR code on bottom-left corner of certificate
    if (qrDataUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(118, 828, 164, 164);
          ctx.drawImage(img, 126, 836, 148, 148);
          ctx.fillStyle = '#94A3B8';
          ctx.font = '16px monospace';
          ctx.fillText(activeCertId, 200, 1018);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = qrDataUrl;
      });
    }

    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 23px Cairo, sans-serif';
    ctx.fillText(
      'الهيئة السودانية لتمكين الشباب — منصة شباب السودان التقنية',
      840,
      980
    );

    return canvas;
  };

  const handleDownloadCertificatePng = async () => {
    if (!stats.certificateUnlocked) return;
    const canvas = await renderCertificateCanvas();
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `شهادة-${activeCertId || studentDisplayName.replace(/\s+/g, '-')}.png`;
    a.click();
  };

  const handleDownloadCertificatePdf = async () => {
    if (!stats.certificateUnlocked) return;
    const canvas = await renderCertificateCanvas();
    if (!canvas) return;
    downloadCanvasAsPdf(canvas, `شهادة-${activeCertId || studentDisplayName.replace(/\s+/g, '-')}.pdf`);
  };

  return (
    <section className="mx-auto w-full max-w-[1280px] overflow-x-hidden px-4 py-6 sm:px-6 space-y-6">
      {/* Header & Quick Verify Action */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
            تتبع الإنجاز وشهادة الإتمام الرسمية
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            الدروس والاختبارات والمحاكاة مجانية ومتاحة للجميع دون تسجيل. أنشئ حساباً اختيارياً
            لحفظ تقدمك والعودة لآخر درس، وإصدار شهادة إتمام موثقة (SYEA-2026-XXXXXX) بعد اجتياز
            مهام المحاكاة الخمس والاختبار النهائي (الفصل 10).
          </p>
        </div>

        <button
          type="button"
          onClick={() => onGoToVerify(activeCertId || undefined)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#131C29] px-4 py-2.5 text-xs font-semibold text-sky-300 hover:border-sky-500 cursor-pointer shrink-0"
        >
          <QrCode className="h-4 w-4" />
          <span>التحقق من صحة شهادة</span>
        </button>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="text-xs text-slate-400">نسبة الإنجاز الكلية</div>
          <div className="mt-1 font-mono-tech text-2xl font-bold text-emerald-400 tabular-nums">
            {stats.overallPct}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="text-xs text-slate-400">الفصول المجتازة</div>
          <div className="mt-1 font-mono-tech text-2xl font-bold text-white tabular-nums">
            {stats.completedChapters} / {ALL_LESSONS.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="text-xs text-slate-400">متوسط نتائج الاختبارات</div>
          <div className="mt-1 font-mono-tech text-2xl font-bold text-sky-400 tabular-nums">
            {stats.avgScore}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="text-xs text-slate-400">مهام المحاكاة (≥80%)</div>
          <div className="mt-1 font-mono-tech text-xl font-bold text-slate-100 tabular-nums">
            {stats.passedScenariosCount} / 5 · {stats.simulatorAvgScore}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Certificate Preview, Server Status & Export Controls */}
        <div className="lg:col-span-7 min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-4">
            {/* Optional Registration / Signed-In Status Banner */}
            {!user || !userProfile ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-700/60 bg-sky-950/30 p-3.5 text-xs">
                <div className="flex items-center gap-2.5 text-sky-100">
                  <LogIn className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>
                    {!user
                      ? 'التصفح والتعلم متاحان للجميع مجاناً. إنشاء الحساب اختياري لحفظ تقدمك وإصدار الشهادة الموثقة عند التخرج.'
                      : 'أكمل نموذج بيانات المتدرب (الاسم والولاية والجهة) لتفعيل إصدار شهادتك الرسمية.'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!user ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openAuthModal('login')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#0B111A] px-3 py-2 font-semibold text-white hover:border-slate-400 cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>تسجيل الدخول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAuthModal('register')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#007229] px-3.5 py-2 font-bold text-white hover:bg-[#008b3d] cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>إنشاء حساب</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openAuthModal('register')}
                      className="rounded-lg bg-[#007229] px-3.5 py-2 font-bold text-white hover:bg-[#008b3d] cursor-pointer"
                    >
                      إكمال التسجيل
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-800/50 bg-emerald-950/25 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-emerald-200">
                  <UserCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>
                    مسجل باسم: <strong>{userProfile.fullName}</strong> ({userProfile.state})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
                >
                  تعديل الملف
                </button>
              </div>
            )}

            {/* Editable Name only before server certificate is permanently issued */}
            {!certificateRecord && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-300">
                  اسم المتدرب للمعاينة (يُعتمد الاسم الرسمي عند إصدار الشهادة):
                </span>
                <input
                  type="text"
                  value={progress.studentName}
                  onChange={(e) => onUpdateStudentName(e.target.value)}
                  placeholder="اكتب اسمك الكامل بالعربية..."
                  className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#008B3D] focus:outline-none"
                />
              </label>
            )}

            {/* Lock / Unlock Requirement Checklist */}
            {!stats.certificateUnlocked && (
              <div className="rounded-xl border border-amber-600/50 bg-amber-950/25 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Lock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-amber-100">
                    <strong className="block text-sm text-amber-300 mb-0.5">
                      {stats.allRequirementsMet
                        ? 'مكتمل المتطلبات العلمية — بانتظار تسجيل الحساب لإصدار الشهادة'
                        : 'متطلبات إصدار شهادة إتمام الدورة'}
                    </strong>
                    {stats.allRequirementsMet
                      ? 'اجتزت مهام المحاكاة الخمس والاختبار النهائي! سجّل الدخول أو أنشئ حساباً وأكمل بياناتك ليتم إصدار رقم الشهادة الموثق تلقائياً.'
                      : 'تُفتح الشهادة الرسمية تلقائياً عند استيفاء الشروط الثلاثة التالية: وجود حساب مسجل، واجتياز المهام الخمس في المحاكاة (≥80%)، واجتياز الاختبار النهائي في الفصل العاشر (≥60%).'}
                  </div>
                </div>

                {/* 3 Clear Eligibility Gates */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="flex items-center justify-between rounded-md border border-slate-800 bg-[#0B111A]/85 px-2.5 py-2">
                    <span className="text-slate-200">1. حساب المتدرب</span>
                    <span
                      className={`font-bold ${
                        user && userProfile ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {user && userProfile ? 'مكتمل ✓' : user ? 'أكمل البيانات' : 'اختياري للتعلم'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-slate-800 bg-[#0B111A]/85 px-2.5 py-2">
                    <span className="text-slate-200">2. مهام المحاكاة</span>
                    <span
                      className={`font-mono-tech font-bold tabular-nums ${
                        stats.allScenariosPassed ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {stats.passedScenariosCount}/5 (≥80%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-slate-800 bg-[#0B111A]/85 px-2.5 py-2">
                    <span className="text-slate-200">3. الاختبار النهائي (ف10)</span>
                    <span
                      className={`font-mono-tech font-bold tabular-nums ${
                        stats.finalExamPassed ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {stats.finalExamScore !== null ? `${stats.finalExamScore}%` : 'لم يُقدّم'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  {SIMULATOR_SCENARIOS.map((sc) => {
                    const score = progress.simulatorScenarios?.[sc.id];
                    const passed = (score ?? 0) >= 80;
                    return (
                      <div
                        key={sc.id}
                        className="flex items-center justify-between rounded-md border border-slate-800 bg-[#0B111A]/80 px-2.5 py-1.5"
                      >
                        <span className="truncate text-slate-200">{sc.shortTitle}</span>
                        <span
                          className={`font-mono-tech font-bold tabular-nums ${
                            passed
                              ? 'text-emerald-400'
                              : score !== undefined
                              ? 'text-amber-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {score !== undefined ? `${score}%` : 'لم تُنجز'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!stats.allScenariosPassed && (
                    <button
                      type="button"
                      onClick={onGoToSimulator}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#007229] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
                    >
                      <Plane className="h-3.5 w-3.5" />
                      <span>الانتقال إلى محاكاة الطيران</span>
                    </button>
                  )}

                  {!stats.finalExamPassed && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(10)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-600/70 bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-900/60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>فتح الاختبار النهائي (الفصل 10)</span>
                    </button>
                  )}

                  {(!user || !userProfile) && (
                    <>
                      {!user ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openAuthModal('login')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#0B111A] px-3.5 py-2 text-xs font-semibold text-white hover:border-slate-400 cursor-pointer"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            <span>تسجيل الدخول</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openAuthModal('register')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#007229] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>إنشاء حساب</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openAuthModal('register')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#007229] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>إكمال التسجيل لإصدار الشهادة</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Visual Certificate Card */}
            <div
              className={`relative overflow-hidden rounded-xl border p-6 sm:p-8 text-center ${
                stats.certificateUnlocked
                  ? 'border-emerald-600/60 bg-[#0B111A]'
                  : 'border-slate-800 bg-[#0B111A]/70 opacity-75'
              }`}
            >
              {/* Sudan Flag Top Ribbon */}
              <div className="absolute top-0 inset-x-0 flex h-2">
                <div className="w-1/4 bg-[#007229]" />
                <div className="flex-1 flex flex-col">
                  <div className="h-1/3 bg-[#D21034]" />
                  <div className="h-1/3 bg-white" />
                  <div className="h-1/3 bg-black" />
                </div>
              </div>

              <div className="mt-2 flex flex-col items-center gap-1">
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-[#131C29] px-3.5 py-1 text-[11px] font-bold text-amber-300">
                  <Award className="h-4 w-4 text-amber-400" />
                  <span>الهيئة السودانية لتمكين الشباب</span>
                </div>
                <div className="text-xs font-bold text-emerald-400">
                  منصة شباب السودان التقنية
                </div>
              </div>

              <h2 className="mt-2 font-display text-2xl font-extrabold text-white">
                شهادة اجتياز محاكاة الطيران التفاعلية
              </h2>
              <p className="mt-3 text-xs text-slate-400">تُمنح هذه الشهادة الموثقة إلى:</p>
              <div className="mt-1.5 font-display text-2xl font-bold text-sky-300">
                {studentDisplayName}
              </div>
              <p className="mt-3 text-xs sm:text-sm leading-relaxed text-slate-300">
                لاجتيازه مهام التدريب الخمسة في{' '}
                <strong>مختبر بيرقدار أقنجي التفاعلي</strong> بتقييم محاكاة{' '}
                <span className="font-mono-tech font-bold text-white tabular-nums">
                  {certificateRecord?.scorePct ?? stats.simulatorAvgScore}%
                </span>{' '}
                ونسبة إنجاز كلية{' '}
                <span className="font-mono-tech font-bold text-white tabular-nums">
                  {stats.overallPct}%
                </span>
                .
              </p>

              {/* Official Certificate ID & Scannable QR Code */}
              {activeCertId && (
                <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-4 rounded-xl border border-slate-800 bg-[#131C29] p-3">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`رمز التحقق من الشهادة ${activeCertId}`}
                      className="h-20 w-20 rounded-md bg-white p-1"
                    />
                  )}
                  <div className="text-right space-y-1">
                    <div className="text-[11px] text-slate-400">رقم التحقق الرسمي للشهادة:</div>
                    <div className="font-mono-tech text-base font-bold tracking-wider text-emerald-300">
                      {activeCertId}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      امسح الرمز للتحقق الفوري دون تسجيل دخول
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4 text-xs text-slate-400">
                <span>
                  المطور: <strong className="text-slate-200">معاوية إسماعيل إبراهيم</strong>
                </span>
                <span>
                  تاريخ الإصدار:{' '}
                  <strong className="text-slate-200">
                    {certificateRecord?.issuedDateLabel ||
                      new Date().toLocaleDateString('ar-SD', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                  </strong>
                </span>
              </div>
            </div>

            {/* Download PNG, PDF & Print Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!stats.certificateUnlocked}
                onClick={() => void handleDownloadCertificatePng()}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white ${
                  stats.certificateUnlocked
                    ? 'bg-[#007229] hover:bg-[#008b3d] cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Download className="h-4 w-4" />
                <span>تحميل صورة (PNG)</span>
              </button>

              <button
                type="button"
                disabled={!stats.certificateUnlocked}
                onClick={() => void handleDownloadCertificatePdf()}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white ${
                  stats.certificateUnlocked
                    ? 'bg-sky-700 hover:bg-sky-600 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <FileText className="h-4 w-4" />
                <span>تحميل ملف (PDF)</span>
              </button>

              <button
                type="button"
                disabled={!stats.certificateUnlocked}
                onClick={() => window.print()}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs sm:text-sm font-medium ${
                  stats.certificateUnlocked
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer'
                    : 'border-slate-800 bg-slate-900 text-slate-600 cursor-not-allowed'
                }`}
              >
                <Printer className="h-4 w-4" />
                <span>طباعة</span>
              </button>
            </div>
          </div>

          <PlatformEmblem
            size="lg"
            avatarUrl={progress.developerAvatarDataUrl}
            onUploadAvatar={onUpdateDeveloperAvatar}
            allowUpload={true}
          />
        </div>

        {/* Simulator Attempts Log, Chapter Progress & Sync Card */}
        <div className="lg:col-span-5 min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              سجل محاولات المحاكاة ({stats.passedScenariosCount}/5 مجتازة)
            </h3>
            {progress.simulatorAttempts.length === 0 ? (
              <p className="text-xs text-slate-400">
                لا توجد محاولات مسجلة بعد. ابدأ بأول مهمة في تبويب «محاكاة الطيران».
              </p>
            ) : (
              <div className="space-y-2">
                {progress.simulatorAttempts.slice(0, 6).map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B111A]/80 px-3 py-2 text-xs"
                  >
                    <div className="truncate">
                      <div className="font-semibold text-slate-200 truncate">
                        {att.scenarioTitle}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(att.timestamp).toLocaleDateString('ar-SD', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 mr-2 font-mono-tech tabular-nums">
                      <span className="inline-flex items-center text-amber-300">
                        {Array.from({ length: att.stars }).map((_, idx) => (
                          <Star key={idx} className="h-3 w-3 fill-amber-300" />
                        ))}
                      </span>
                      <span
                        className={`font-bold ${
                          att.passed ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {att.score}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">سجل الفصول العشرة</h3>
            <div className="space-y-2">
              {ALL_LESSONS.map((lesson) => {
                const cp = progress.chapters[lesson.id];
                const score = cp?.quizScore;
                const done = cp?.quizSubmitted && (score ?? 0) >= 60;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => onOpenLesson(lesson.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#0B111A]/80 px-3 py-2 text-right text-xs hover:border-slate-600 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          done ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                      <span className="truncate text-slate-200">
                        {lesson.id}. {lesson.title}
                      </span>
                    </div>
                    <span className="font-mono-tech text-slate-400 shrink-0 mr-2 tabular-nums">
                      {score !== null && score !== undefined ? `${score}%` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
              <Wifi className="h-4 w-4" />
              <span>مزامنة السحابة والعمل دون اتصال</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              يُحفظ تقدمك تلقائياً في المتصفح ويُزامَن مع خادم Firebase عند تسجيل الدخول، كما يتم
              ترحيل أي نتائج سابقة تلقائياً إلى حسابك.
            </p>
            <button
              type="button"
              onClick={onResetProgress}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300 hover:bg-red-950/60 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة تعيين التقدم المحلي</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
