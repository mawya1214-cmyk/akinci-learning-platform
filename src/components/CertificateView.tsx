import React, { useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Lock,
  LogIn,
  Plane,
  Printer,
  QrCode,
  RotateCcw,
  Share2,
  ShieldCheck,
  Star,
  UserCheck,
  UserPlus,
  Wifi,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { ALL_LESSONS } from '../data/lessons';
import { SimulatorScenarioId, StudentProgressState } from '../types/curriculum';
import { saveCertificateCanvasAsPdf } from '../utils/pdfExport';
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
  const certificateCardRef = useRef<HTMLDivElement | null>(null);
  const lastPngRef = useRef<{ blob: Blob; dataUrl: string; fileName: string } | null>(null);
  const [actionBusy, setActionBusy] = useState<'png' | 'pdf' | 'print' | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    canRetryManualPng?: boolean;
  } | null>(null);
  const [manualSaveImageUrl, setManualSaveImageUrl] = useState<string | null>(null);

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
      allRequirementsMet && Boolean(user && userProfile && certificateRecord?.certId);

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

  const captureCertificateCanvas = async (): Promise<HTMLCanvasElement> => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready.catch(() => {});
    }
    const targetEl = certificateCardRef.current;
    if (!targetEl) {
      throw new Error('تعذر العثور على عنصر بطاقة الشهادة في الصفحة.');
    }

    return html2canvas(targetEl, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#0b1220',
      logging: false,
      onclone: (clonedDoc, clonedEl) => {
        if (clonedDoc.body) {
          clonedDoc.body.style.backgroundColor = '#0b1220';
          clonedDoc.body.style.color = '#f8fafc';
        }
        clonedDoc.querySelectorAll('style').forEach((styleTag) => {
          const css = styleTag.textContent;
          if (!css || !/oklch|oklab|color-mix/i.test(css)) return;
          styleTag.textContent = css
            .replace(/color-mix\([^;{}]*\)/gi, '#1e293b')
            .replace(/oklch\([^)]*\)/gi, '#0b1220')
            .replace(/oklab\([^)]*\)/gi, '#0b1220');
        });
        const view = clonedDoc.defaultView;
        if (view && clonedEl) {
          const nodes = [clonedEl, ...Array.from(clonedEl.querySelectorAll<HTMLElement>('*'))];
          nodes.forEach((node) => {
            const cs = view.getComputedStyle(node);
            if (/oklch|oklab|color-mix/i.test(cs.color)) node.style.color = '#f8fafc';
            if (/oklch|oklab|color-mix/i.test(cs.backgroundColor)) {
              node.style.backgroundColor = 'transparent';
            }
            if (/oklch|oklab|color-mix/i.test(cs.borderTopColor)) node.style.borderColor = '#1e293b';
            if (/oklch|oklab|color-mix/i.test(cs.outlineColor)) {
              node.style.outlineColor = 'transparent';
            }
            if (/oklch|oklab|color-mix/i.test(cs.textDecorationColor)) {
              node.style.textDecorationColor = 'currentColor';
            }
          });
        }
      },
    });
  };

  const openImagePreviewForManualSave = (dataUrl: string) => {
    const html = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>حفظ الشهادة</title>
    <style>
      body { margin: 0; padding: 20px; background: #0b1220; color: #f8fafc; font-family: Tahoma, Arial, sans-serif; text-align: center; }
      p { margin: 0 0 14px; font-size: 16px; font-weight: bold; color: #38bdf8; }
      img { max-width: 100%; height: auto; border-radius: 12px; border: 1px solid #334155; }
    </style>
  </head>
  <body>
    <p>اضغط مطولاً على الصورة واختر حفظ</p>
    <img src="${dataUrl}" alt="شهادة إتمام الدورة" />
  </body>
</html>`;

    const win = window.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      setManualSaveImageUrl(dataUrl);
    }
  };

  const runPngShareOrFallback = async (blob: Blob, dataUrl: string, fileName: string) => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'شهادة إتمام الدورة — منصة شباب السودان التقنية',
          });
          setActionFeedback({
            type: 'success',
            text: 'تمت مشاركة/حفظ صورة الشهادة بنجاح.',
          });
          return;
        }
      }
    } catch (shareErr) {
      console.error('Navigator share fallback error:', shareErr);
      if (shareErr instanceof DOMException && shareErr.name === 'AbortError') {
        setActionFeedback({
          type: 'info',
          text: 'تم إلغاء المشاركة — اضغط مطولاً على الصورة أدناه واختر حفظ.',
        });
        openImagePreviewForManualSave(dataUrl);
        return;
      }
    }

    openImagePreviewForManualSave(dataUrl);
    setActionFeedback({
      type: 'info',
      text: 'اضغط مطولاً على الصورة واختر حفظ.',
    });
  };

  const handleDownloadCertificatePng = async () => {
    if (!stats.certificateUnlocked || actionBusy) return;
    setActionBusy('png');
    setActionFeedback(null);
    const certNumber = activeCertId || 'SYEA';
    const fileName = `certificate-${certNumber}.png`;

    try {
      const canvas = await captureCertificateCanvas();
      const dataUrl = canvas.toDataURL('image/png');
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('فشل تحويل الشهادة إلى صورة PNG عبر canvas.toBlob.'));
        }, 'image/png');
      });

      lastPngRef.current = { blob, dataUrl, fileName };

      let anchorSucceeded = false;
      try {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        if ('download' in anchor) {
          anchor.href = objectUrl;
          anchor.download = fileName;
          anchor.rel = 'noopener';
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          anchorSucceeded = true;
          window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch (anchorErr) {
        console.error('Anchor PNG download failed, trying share/preview fallback:', anchorErr);
      }

      if (anchorSucceeded) {
        setActionFeedback({
          type: 'success',
          text: `تم تجهيز وتحميل صورة الشهادة (${fileName}) بنجاح.`,
          canRetryManualPng: true,
        });
      } else {
        await runPngShareOrFallback(blob, dataUrl, fileName);
      }
    } catch (err) {
      console.error('Certificate PNG export error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setActionFeedback({
        type: 'error',
        text: `تعذر تحميل صورة الشهادة (PNG): ${msg}`,
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleDownloadCertificatePdf = async () => {
    if (!stats.certificateUnlocked || actionBusy) return;
    setActionBusy('pdf');
    setActionFeedback(null);
    const certNumber = activeCertId || 'SYEA';

    try {
      const canvas = await captureCertificateCanvas();
      saveCertificateCanvasAsPdf(canvas, certNumber);
      setActionFeedback({
        type: 'success',
        text: `تم حفظ ملف الشهادة بصيغة PDF (certificate-${certNumber}.pdf) بنجاح.`,
      });
    } catch (err) {
      console.error('Certificate PDF export error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setActionFeedback({
        type: 'error',
        text: `تعذر إنشاء ملف PDF: ${msg}`,
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handlePrintCertificate = async () => {
    if (!stats.certificateUnlocked || actionBusy) return;
    setActionBusy('print');
    setActionFeedback(null);

    let iframe: HTMLIFrameElement | null = null;
    try {
      const canvas = await captureCertificateCanvas();
      const dataUrl = canvas.toDataURL('image/png');

      iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';
      document.body.appendChild(iframe);

      const frameWin = iframe.contentWindow;
      const frameDoc = iframe.contentDocument || frameWin?.document;
      if (!frameWin || !frameDoc) {
        throw new Error('تعذر إنشاء إطار الطباعة المخفي.');
      }

      const printHtml = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <title>طباعة الشهادة - ${activeCertId}</title>
    <style>
      @page { size: A4 landscape; margin: 8mm; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #0b1220;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      img {
        max-width: 100%;
        max-height: 100%;
        width: auto;
        height: auto;
        object-fit: contain;
        display: block;
      }
    </style>
  </head>
  <body>
    <img id="cert-print-img" src="${dataUrl}" alt="شهادة إتمام الدورة" />
  </body>
</html>`;

      await new Promise<void>((resolve, reject) => {
        const timeoutId = window.setTimeout(() => {
          reject(new Error('انتهت مهلة تحميل صورة الشهادة للطباعة.'));
        }, 5000);

        frameDoc.open();
        frameDoc.write(printHtml);
        frameDoc.close();

        const imgEl = frameDoc.getElementById('cert-print-img') as HTMLImageElement | null;
        if (!imgEl) {
          window.clearTimeout(timeoutId);
          reject(new Error('تعذر إدراج الشهادة في صفحة الطباعة.'));
          return;
        }
        if (imgEl.complete) {
          window.clearTimeout(timeoutId);
          resolve();
          return;
        }
        imgEl.onload = () => {
          window.clearTimeout(timeoutId);
          resolve();
        };
        imgEl.onerror = () => {
          window.clearTimeout(timeoutId);
          reject(new Error('تعذر تحميل صورة الشهادة للطباعة.'));
        };
      });

      if (typeof frameWin.print !== 'function') {
        throw new Error('المتصفح الحالي لا يدعم أمر الطباعة من هذا الوضع.');
      }

      frameWin.focus();
      frameWin.print();

      setActionFeedback({
        type: 'success',
        text: 'تم إرسال الشهادة إلى نافذة الطباعة. إذا لم تظهر نافذة الطباعة على جهازك، حمّل PDF ثم اطبعه.',
      });
    } catch (err) {
      console.error('Certificate print error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setActionFeedback({
        type: 'error',
        text: `حمّل PDF ثم اطبعه (${msg})`,
      });
    } finally {
      const createdFrame = iframe;
      if (createdFrame) {
        window.setTimeout(() => {
          if (createdFrame.parentNode) {
            createdFrame.parentNode.removeChild(createdFrame);
          }
        }, 4000);
      }
      setActionBusy(null);
    }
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

            {/* Visual Certificate Card (hex-only palette for html2canvas compatibility + locked watermark preview) */}
            <div
              ref={certificateCardRef}
              className="relative overflow-hidden rounded-xl border p-6 sm:p-8 text-center"
              style={{
                backgroundColor: '#0B1220',
                borderColor: stats.certificateUnlocked ? '#059669' : '#334155',
              }}
            >
              {/* Sudan Flag Top Ribbon */}
              <div className="absolute top-0 inset-x-0 flex h-2">
                <div className="w-1/4" style={{ backgroundColor: '#007229' }} />
                <div className="flex-1 flex flex-col">
                  <div className="h-1/3" style={{ backgroundColor: '#D21034' }} />
                  <div className="h-1/3" style={{ backgroundColor: '#FFFFFF' }} />
                  <div className="h-1/3" style={{ backgroundColor: '#070A0F' }} />
                </div>
              </div>

              {/* Locked Watermark Overlay before official issuance */}
              {!stats.certificateUnlocked && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center select-none"
                  style={{ backgroundColor: 'rgba(11, 18, 32, 0.42)' }}
                >
                  <div
                    className="rounded-xl border-2 px-6 py-2.5 text-center -rotate-12"
                    style={{
                      borderColor: 'rgba(251, 191, 36, 0.55)',
                      backgroundColor: 'rgba(19, 28, 41, 0.88)',
                    }}
                  >
                    <div
                      className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide"
                      style={{ color: '#FBBF24' }}
                    >
                      معاينة فقط
                    </div>
                    <div className="text-[11px] font-semibold" style={{ color: '#CBD5E1' }}>
                      مقفلة حتى اجتياز الشروط والإصدار الرسمي
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-2 flex flex-col items-center gap-1">
                <div
                  className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[11px] font-bold"
                  style={{
                    borderColor: 'rgba(245, 158, 11, 0.45)',
                    backgroundColor: '#131C29',
                    color: '#FCD34D',
                  }}
                >
                  <Award className="h-4 w-4" style={{ color: '#FBBF24' }} />
                  <span>الهيئة السودانية لتمكين الشباب</span>
                </div>
                <div className="text-xs font-bold" style={{ color: '#34D399' }}>
                  منصة شباب السودان التقنية
                </div>
              </div>

              <h2
                className="mt-2 font-display text-2xl font-extrabold"
                style={{ color: '#FFFFFF' }}
              >
                شهادة اجتياز محاكاة الطيران التفاعلية
              </h2>

              {!stats.certificateUnlocked ? (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-bold"
                  style={{
                    borderColor: 'rgba(251, 191, 36, 0.45)',
                    backgroundColor: 'rgba(120, 53, 15, 0.35)',
                    color: '#FDE68A',
                  }}
                >
                  <Lock className="h-3 w-3" />
                  <span>نموذج معاينة مقفل — بانتظار استيفاء شروط الإصدار</span>
                </div>
              ) : null}

              <p className="mt-3 text-xs" style={{ color: '#94A3B8' }}>
                تُمنح هذه الشهادة الموثقة إلى:
              </p>
              <div
                className="mt-1.5 font-display text-2xl font-bold"
                style={{ color: '#7DD3FC' }}
              >
                {studentDisplayName}
              </div>

              {stats.certificateUnlocked ? (
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: '#CBD5E1' }}>
                  لاجتيازه مهام التدريب الخمسة في{' '}
                  <strong style={{ color: '#FFFFFF' }}>مختبر بيرقدار أقنجي التفاعلي</strong> بتقييم
                  محاكاة{' '}
                  <span
                    className="font-mono-tech font-bold tabular-nums"
                    style={{ color: '#FFFFFF' }}
                  >
                    {certificateRecord?.scorePct ?? stats.simulatorAvgScore}%
                  </span>{' '}
                  ونسبة إنجاز كلية{' '}
                  <span
                    className="font-mono-tech font-bold tabular-nums"
                    style={{ color: '#FFFFFF' }}
                  >
                    {stats.overallPct}%
                  </span>
                  .
                </p>
              ) : (
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: '#94A3B8' }}>
                  نموذج معاينة — تُصدر الشهادة المعتمدة تلقائياً برقم فريد ورمز تحقق QR فور اجتياز
                  مهام المحاكاة الخمس (≥80%) والاختبار النهائي وإتمام التسجيل.
                </p>
              )}

              {/* Official Certificate ID & Scannable QR Code (shown only after official issuance) */}
              {stats.certificateUnlocked && activeCertId ? (
                <div
                  className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-4 rounded-xl border p-3"
                  style={{ borderColor: '#1E293B', backgroundColor: '#131C29' }}
                >
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`رمز التحقق من الشهادة ${activeCertId}`}
                      className="h-20 w-20 rounded-md p-1"
                      style={{ backgroundColor: '#FFFFFF' }}
                    />
                  )}
                  <div className="text-right space-y-1">
                    <div className="text-[11px]" style={{ color: '#94A3B8' }}>
                      رقم التحقق الرسمي للشهادة:
                    </div>
                    <div
                      className="font-mono-tech text-base font-bold tracking-wider"
                      style={{ color: '#6EE7B7' }}
                    >
                      {activeCertId}
                    </div>
                    <div className="text-[10px]" style={{ color: '#94A3B8' }}>
                      امسح الرمز للتحقق الفوري دون تسجيل دخول
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="mt-4 flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs"
                  style={{ borderColor: '#1E293B', backgroundColor: '#131C29', color: '#94A3B8' }}
                >
                  <Lock className="h-4 w-4 shrink-0" style={{ color: '#FBBF24' }} />
                  <span>رقم الشهادة الفريد (SYEA-2026-XXXXXX) ورمز QR يظهران بعد الإصدار الفعلي</span>
                </div>
              )}

              <div
                className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-4 text-xs"
                style={{ borderColor: '#1E293B', color: '#94A3B8' }}
              >
                <span>
                  المطور:{' '}
                  <strong style={{ color: '#E2E8F0' }}>معاوية إسماعيل إبراهيم</strong>
                </span>
                <span>
                  {stats.certificateUnlocked ? 'تاريخ الإصدار: ' : 'حالة الشهادة: '}
                  <strong style={{ color: '#E2E8F0' }}>
                    {stats.certificateUnlocked
                      ? certificateRecord?.issuedDateLabel ||
                        new Date().toLocaleDateString('ar-SD', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })
                      : 'معاينة مقفلة (غير صادرة بعد)'}
                  </strong>
                </span>
              </div>
            </div>

            {/* Download PNG, PDF & Print Actions (enabled strictly after official issuance) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!stats.certificateUnlocked || actionBusy !== null}
                  title={
                    stats.certificateUnlocked
                      ? 'تحميل الشهادة كصورة PNG عالية الدقة'
                      : 'يُفعّل بعد استيفاء الشروط وإصدار رقم الشهادة'
                  }
                  onClick={() => void handleDownloadCertificatePng()}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors ${
                    stats.certificateUnlocked && actionBusy === null
                      ? 'bg-[#007229] hover:bg-[#008b3d] cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {actionBusy === 'png' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>{actionBusy === 'png' ? 'جاري تجهيز PNG...' : 'تحميل صورة (PNG)'}</span>
                </button>

                <button
                  type="button"
                  disabled={!stats.certificateUnlocked || actionBusy !== null}
                  title={
                    stats.certificateUnlocked
                      ? 'تحميل الشهادة كملف PDF (A4 أفقي)'
                      : 'يُفعّل بعد استيفاء الشروط وإصدار رقم الشهادة'
                  }
                  onClick={() => void handleDownloadCertificatePdf()}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors ${
                    stats.certificateUnlocked && actionBusy === null
                      ? 'bg-sky-700 hover:bg-sky-600 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {actionBusy === 'pdf' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  <span>{actionBusy === 'pdf' ? 'جاري إنشاء PDF...' : 'تحميل ملف (PDF)'}</span>
                </button>

                <button
                  type="button"
                  disabled={!stats.certificateUnlocked || actionBusy !== null}
                  title={
                    stats.certificateUnlocked
                      ? 'طباعة الشهادة (A4 أفقي)'
                      : 'يُفعّل بعد استيفاء الشروط وإصدار رقم الشهادة'
                  }
                  onClick={() => void handlePrintCertificate()}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors ${
                    stats.certificateUnlocked && actionBusy === null
                      ? 'border-slate-600 bg-slate-800 text-white hover:bg-slate-700 cursor-pointer'
                      : 'border-slate-800 bg-slate-900 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  {actionBusy === 'print' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  <span>{actionBusy === 'print' ? 'جاري تحضير الطباعة...' : 'طباعة'}</span>
                </button>
              </div>

              {actionFeedback && (
                <div
                  role="status"
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                    actionFeedback.type === 'success'
                      ? 'border-emerald-600/60 bg-emerald-950/40 text-emerald-100'
                      : actionFeedback.type === 'error'
                      ? 'border-red-600/60 bg-red-950/40 text-red-100'
                      : 'border-sky-600/60 bg-sky-950/40 text-sky-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {actionFeedback.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle
                        className={`h-4 w-4 shrink-0 ${
                          actionFeedback.type === 'error' ? 'text-red-400' : 'text-sky-400'
                        }`}
                      />
                    )}
                    <span>{actionFeedback.text}</span>
                  </div>

                  {actionFeedback.canRetryManualPng && lastPngRef.current && (
                    <button
                      type="button"
                      onClick={() => {
                        const saved = lastPngRef.current;
                        if (saved) {
                          void runPngShareOrFallback(saved.blob, saved.dataUrl, saved.fileName);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/50 bg-[#0B111A] px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-slate-900 cursor-pointer"
                    >
                      <Share2 className="h-3 w-3" />
                      <span>لم يبدأ التنزيل؟ حفظ/مشاركة الصورة</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Inline Fallback Image Modal if popup window is blocked */}
            {manualSaveImageUrl && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
              >
                <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#131C29] p-4 sm:p-5 space-y-3 text-center">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-sky-300">
                      اضغط مطولاً على الصورة واختر حفظ
                    </span>
                    <button
                      type="button"
                      onClick={() => setManualSaveImageUrl(null)}
                      aria-label="إغلاق المعاينة"
                      className="rounded-lg border border-slate-700 bg-[#0B111A] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <img
                    src={manualSaveImageUrl}
                    alt="صورة الشهادة للحفظ"
                    className="w-full rounded-xl border border-slate-700"
                  />
                </div>
              </div>
            )}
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
