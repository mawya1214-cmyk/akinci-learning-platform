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
import { parseFirestoreIssuanceError, useFirebase } from '../contexts/FirebaseContext';
import { ALL_LESSONS } from '../data/lessons';
import {
  computeProgressMetrics,
  ProgressSyncErrorInfo,
  ProgressSyncStatus,
} from '../hooks/useProgress';
import {
  FirestoreProgressRecord,
  SimulatorScenarioId,
  StudentProgressState,
} from '../types/curriculum';
import { saveCertificateCanvasAsPdf } from '../utils/pdfExport';
import { SIMULATOR_SCENARIOS } from './CivilianSimulatorView';
import { PlatformEmblem } from './PlatformEmblem';

interface CertificateViewProps {
  progress: StudentProgressState;
  remoteProgress: FirestoreProgressRecord | null;
  remoteProgressLoading: boolean;
  progressSyncPending: boolean;
  progressSyncStatus: ProgressSyncStatus;
  progressSyncError: string | null;
  progressSyncErrorInfo: ProgressSyncErrorInfo | null;
  onSyncProgressNow: () => Promise<FirestoreProgressRecord | null>;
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
  remoteProgress,
  remoteProgressLoading,
  progressSyncPending,
  progressSyncStatus,
  progressSyncError,
  progressSyncErrorInfo,
  onSyncProgressNow,
  onUpdateStudentName,
  onUpdateDeveloperAvatar,
  onOpenLesson,
  onGoToSimulator,
  onGoToVerify,
  onResetProgress,
}) => {
  const {
    user,
    userProfile,
    profileLoading,
    certificateRecord,
    certificateLoading,
    certificateError,
    issueCertificateAtomic,
    refreshProfile,
    openAuthModal,
  } = useFirebase();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const certificateCardRef = useRef<HTMLDivElement | null>(null);
  const lastPngRef = useRef<{ blob: Blob; dataUrl: string; fileName: string } | null>(null);
  const [actionBusy, setActionBusy] = useState<'png' | 'pdf' | 'print' | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    canRetryManualPng?: boolean;
  } | null>(null);
  const [issuingBusy, setIssuingBusy] = useState(false);
  const [issueError, setIssueError] = useState<{
    code: string;
    arabicReason: string;
    rawMessage: string;
  } | null>(null);
  const [issueSuccessMsg, setIssueSuccessMsg] = useState<string | null>(null);
  const [manualSaveImageUrl, setManualSaveImageUrl] = useState<string | null>(null);

  // Local practice metrics (used ONLY for guest preview KPIs & migration notice, NEVER for eligibility)
  const localPracticeMetrics = useMemo(() => computeProgressMetrics(progress), [progress]);

  // Single Source of Truth for eligibility: ONLY Firestore progress/{uid} + users/{uid} + certificates/{certId}
  const eligibility = useMemo(() => {
    const isSignedIn = Boolean(user);
    const isProfileComplete = Boolean(
      userProfile &&
        (userProfile.fullName ?? '').trim().length >= 2 &&
        (userProfile.state ?? '').trim().length >= 2 &&
        (userProfile.organization ?? '').trim().length >= 2 &&
        (userProfile.contact ?? '').trim().length >= 3
    );
    const currentCertId = userProfile?.certificateId ?? '';
    const isCertSlotAvailable = Boolean(
      userProfile && currentCertId === '' && userProfile.passedCertificate === false
    );
    const isAlreadyIssued = Boolean(
      isSignedIn &&
        currentCertId !== '' &&
        certificateRecord &&
        certificateRecord.certId === currentCertId &&
        certificateRecord.status === 'valid'
    );

    const hasRemoteProgress = Boolean(isSignedIn && remoteProgress);
    const remoteMetrics = remoteProgress ? computeProgressMetrics(remoteProgress) : null;

    // Match firestore.rules fields literally
    const passedScenariosCount = hasRemoteProgress
      ? Number(remoteProgress?.passedScenariosCount ?? 0)
      : 0;
    const simulatorAvgScore = hasRemoteProgress
      ? Number(remoteProgress?.simulatorAvgScore ?? 0)
      : 0;
    const overallPct = hasRemoteProgress
      ? Number(remoteProgress?.overallPct ?? remoteMetrics?.overallPct ?? 0)
      : 0;
    const completedChapters = remoteMetrics?.completedChapters ?? 0;
    const avgQuizScore = remoteMetrics?.avgQuizScore ?? 0;

    const ch10 = hasRemoteProgress ? remoteProgress?.chapters?.['10'] : undefined;
    const finalExamScore =
      ch10?.quizSubmitted && ch10.quizScore !== null && ch10.quizScore !== undefined
        ? Number(ch10.quizScore)
        : null;
    const finalExamPassed = Boolean(ch10?.quizSubmitted && (finalExamScore ?? 0) >= 60);

    const scenarioScoresById: Record<SimulatorScenarioId, number | undefined> = {
      takeoff: hasRemoteProgress ? remoteProgress?.simulatorScenarios?.takeoff : undefined,
      cruise: hasRemoteProgress ? remoteProgress?.simulatorScenarios?.cruise : undefined,
      turn: hasRemoteProgress ? remoteProgress?.simulatorScenarios?.turn : undefined,
      fault_rtl: hasRemoteProgress ? remoteProgress?.simulatorScenarios?.fault_rtl : undefined,
      landing: hasRemoteProgress ? remoteProgress?.simulatorScenarios?.landing : undefined,
    };

    // Literal rules checks matching firestore.rules + curriculum
    const allScenariosPassed = hasRemoteProgress && passedScenariosCount === 5;
    const avgScorePassed = hasRemoteProgress && simulatorAvgScore >= 80;
    const scorePctValidForCert = Math.min(100, Math.round(simulatorAvgScore)) >= 80;
    const allProgressConditionsMet =
      hasRemoteProgress &&
      allScenariosPassed &&
      avgScorePassed &&
      scorePctValidForCert &&
      finalExamPassed;

    const allConditionsMet =
      isSignedIn &&
      isProfileComplete &&
      isCertSlotAvailable &&
      allProgressConditionsMet;

    // Never disable the issuance button because of a stuck sync state:
    // Allow click if signed in + profile complete + no previous cert +
    // either Firestore progress meets all requirements OR local progress meets all requirements (will sync & verify with direct getDoc) OR remote progress has not loaded yet.
    const canAttemptIssue =
      isSignedIn &&
      isProfileComplete &&
      !currentCertId &&
      Boolean(userProfile && userProfile.passedCertificate === false) &&
      (allProgressConditionsMet ||
        localPracticeMetrics.eligibleForCertificate ||
        !hasRemoteProgress);

    let issueDisabledReason: string | null = null;
    if (issuingBusy) {
      issueDisabledReason = 'جاري تنفيذ معاملة إصدار الشهادة في Firestore...';
    } else if (!isSignedIn) {
      issueDisabledReason = 'يلزم تسجيل الدخول بحساب Firebase أولاً.';
    } else if (!userProfile) {
      issueDisabledReason = 'يلزم إنشاء وإكمال ملف المتدرب (users) أولاً.';
    } else if (!isProfileComplete) {
      issueDisabledReason =
        'بيانات التسجيل ناقصة (أكمل الاسم، الولاية، الجهة، ووسيلة التواصل).';
    } else if (currentCertId !== '') {
      issueDisabledReason = `تم إصدار شهادة مسبقاً لهذا الحساب برقم ${currentCertId}.`;
    } else if (userProfile.passedCertificate !== false) {
      issueDisabledReason =
        'حقل passedCertificate في سجل المستخدم ليس false بينما certificateId فارغ.';
    } else if (!allProgressConditionsMet && !localPracticeMetrics.eligibleForCertificate) {
      const missingParts: string[] = [];
      if (!allScenariosPassed) {
        missingParts.push(`اجتياز 5 سيناريوهات محاكاة بنسبة 80% فأكثر (${passedScenariosCount}/5)`);
      }
      if (!avgScorePassed) {
        missingParts.push(`متوسط المحاكاة ≥ 80% (الحالي: ${simulatorAvgScore}%)`);
      }
      if (!finalExamPassed) {
        missingParts.push(
          finalExamScore !== null
            ? `اجتياز اختبار الفصل 10 بنسبة ≥ 60% (الحالي: ${finalExamScore}%)`
            : 'تقديم اختبار الفصل 10 بنسبة ≥ 60%'
        );
      }
      issueDisabledReason =
        missingParts.length > 0
          ? `يجب استيفاء الشروط التدريبية أولاً: ${missingParts.join('، ')}.`
          : 'مستند التقدم في Firestore غير مستوفٍ للشروط بعد.';
    }

    const unmetReasons: string[] = [];
    if (!isSignedIn) {
      unmetReasons.push('لم تسجل الدخول بحسابك بعد (التقدم المحلي لا يُصدر شهادة قبل تسجيل الدخول ومزامنته)');
    } else {
      if (!isProfileComplete) {
        unmetReasons.push('بيانات التسجيل في الملف الشخصي (users) غير مكتملة (الاسم، الولاية، الجهة، وسيلة التواصل)');
      }
      if (!hasRemoteProgress) {
        unmetReasons.push('مستند التقدم progress/{uid} غير مؤكد بعد — اضغط «إصدار الشهادة» للجلب والمزامنة المباشرة');
      } else {
        if (!allScenariosPassed) {
          unmetReasons.push(
            `اجتياز سيناريوهات المحاكاة الخمسة بنسبة 80% فأكثر (المجتاز في Firestore حالياً: ${passedScenariosCount} من 5)`
          );
        }
        if (!avgScorePassed) {
          unmetReasons.push(
            `متوسط المحاكاة في Firestore حالياً ${simulatorAvgScore}% والمطلوب 80% فأكثر`
          );
        }
        if (!finalExamPassed) {
          unmetReasons.push(
            finalExamScore !== null
              ? `درجة الاختبار النهائي (الفصل 10) في Firestore هي ${finalExamScore}% والمطلوب 60% فأكثر`
              : 'لم يُقدّم الاختبار النهائي (الفصل 10) في Firestore بعد (المطلوب 60% فأكثر)'
          );
        }
      }
      if (userProfile && currentCertId !== '' && !certificateRecord) {
        unmetReasons.push(
          `الحساب مرتبط برقم شهادة (${currentCertId}) لكن سجلها في Firestore قيد التحميل أو تعذر جلبه`
        );
      } else if (userProfile && currentCertId === '' && userProfile.passedCertificate !== false) {
        unmetReasons.push('حالة passedCertificate في سجل المستخدم غير متوافقة مع الإصدار الجديد');
      }
    }

    return {
      isSignedIn,
      isProfileComplete,
      isCertSlotAvailable,
      currentCertId,
      isAlreadyIssued,
      hasRemoteProgress,
      passedScenariosCount,
      simulatorAvgScore,
      overallPct,
      completedChapters,
      avgQuizScore,
      finalExamScore,
      finalExamPassed,
      scenarioScoresById,
      allScenariosPassed,
      avgScorePassed,
      scorePctValidForCert,
      allProgressConditionsMet,
      allConditionsMet,
      canAttemptIssue,
      issueDisabledReason,
      unmetReasons,
      certificateUnlocked: isAlreadyIssued,
    };
  }, [
    user,
    userProfile,
    certificateRecord,
    remoteProgress,
    localPracticeMetrics.eligibleForCertificate,
    issuingBusy,
  ]);

  // After issuance, render strictly from Firestore certificateRecord; before issuance show preview name only
  const studentDisplayName = eligibility.certificateUnlocked
    ? certificateRecord?.studentName || userProfile?.fullName || 'الطالب / المتدرب الطموح'
    : userProfile?.fullName || (progress.studentName ?? '').trim() || 'الطالب / المتدرب الطموح';

  const activeCertId = eligibility.certificateUnlocked ? certificateRecord!.certId : '';

  const handleIssueCertificate = async () => {
    if (issuingBusy) return;
    if (!eligibility.canAttemptIssue) {
      setIssueError({
        code: 'failed-precondition',
        arabicReason:
          eligibility.issueDisabledReason ||
          'تعذر بدء الإصدار لأن بعض الشروط الأساسية غير مكتملة بعد.',
        rawMessage: '',
      });
      return;
    }

    setIssuingBusy(true);
    setIssueError(null);
    setIssueSuccessMsg(null);
    try {
      // Sync local progress first if needed (non-blocking if server already has valid progress/{uid})
      if (
        !eligibility.hasRemoteProgress ||
        !eligibility.allProgressConditionsMet ||
        progressSyncPending ||
        progressSyncStatus === 'error'
      ) {
        await onSyncProgressNow().catch((syncErr) => {
          console.error('Pre-issue progress sync error:', syncErr);
          return null;
        });
      }
      // Direct getDoc(users/{uid}) + getDoc(progress/{uid}) + atomic writeBatch(certificates + users)
      const issued = await issueCertificateAtomic();
      setIssueSuccessMsg(
        `تم إصدار الشهادة الرسمية وحفظها في Firestore برقم ${issued.certId} باسم «${issued.studentName}».`
      );
    } catch (err) {
      const parsed = parseFirestoreIssuanceError(err);
      console.error('UI Certificate issuance error:', parsed, err);
      setIssueError(parsed);
    } finally {
      setIssuingBusy(false);
    }
  };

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
    if (!eligibility.certificateUnlocked || actionBusy) return;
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
    if (!eligibility.certificateUnlocked || actionBusy) return;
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
    if (!eligibility.certificateUnlocked || actionBusy) return;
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

      {/* 4 KPI Strip (Firestore progress/{uid} for signed-in users; local practice preview for guests) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            {eligibility.isSignedIn
              ? 'مصدر الأهلية والنتائج: مستند progress/{uid} المحفوظ في Firestore'
              : 'معاينة التقدم المحلي للزائر (تُحتسب أهلية الشهادة من مستند Firestore بعد تسجيل الدخول)'}
          </span>
          {eligibility.isSignedIn && (
            <button
              type="button"
              disabled={progressSyncPending}
              onClick={() => void onSyncProgressNow()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#131C29] px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-500 cursor-pointer disabled:opacity-60"
            >
              {progressSyncStatus === 'syncing' || progressSyncPending ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RotateCcw className="h-3 w-3" />
              )}
              <span>مزامنة وتحديث من Firestore</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
            <div className="text-xs text-slate-400">نسبة الإنجاز الكلية</div>
            <div className="mt-1 font-mono-tech text-2xl font-bold text-emerald-400 tabular-nums">
              {eligibility.isSignedIn ? eligibility.overallPct : localPracticeMetrics.overallPct}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
            <div className="text-xs text-slate-400">الفصول المجتازة</div>
            <div className="mt-1 font-mono-tech text-2xl font-bold text-white tabular-nums">
              {eligibility.isSignedIn
                ? eligibility.completedChapters
                : localPracticeMetrics.completedChapters}{' '}
              / {ALL_LESSONS.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
            <div className="text-xs text-slate-400">متوسط نتائج الاختبارات</div>
            <div className="mt-1 font-mono-tech text-2xl font-bold text-sky-400 tabular-nums">
              {eligibility.isSignedIn ? eligibility.avgQuizScore : localPracticeMetrics.avgQuizScore}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
            <div className="text-xs text-slate-400">مهام المحاكاة (≥80%)</div>
            <div className="mt-1 font-mono-tech text-xl font-bold text-slate-100 tabular-nums">
              {eligibility.isSignedIn
                ? `${eligibility.passedScenariosCount} / 5 · ${eligibility.simulatorAvgScore}%`
                : `${localPracticeMetrics.passedScenariosCount} / 5 · ${localPracticeMetrics.simulatorAvgScore}%`}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Certificate Preview, Eligibility Checklist & Export Controls */}
        <div className="lg:col-span-7 min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-4">
            {/* Optional Registration / Signed-In Status Banner */}
            {!user || !userProfile ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-700/60 bg-sky-950/30 p-3.5 text-xs">
                <div className="flex items-center gap-2.5 text-sky-100">
                  <LogIn className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>
                    {!user
                      ? 'التصفح والتعلم متاحان للجميع مجاناً. سجّل الدخول لنقل تقدمك المحلي إلى Firestore وتفعيل إصدار الشهادة الموثقة.'
                      : 'أكمل نموذج بيانات المتدرب (الاسم والولاية والجهة ووسيلة التواصل) لتفعيل إصدار شهادتك الرسمية.'}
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

            {/* Editable Preview Name only before server certificate is permanently issued */}
            {!eligibility.certificateUnlocked && !userProfile?.certificateId && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-300">
                  اسم المتدرب للمعاينة (تُعتمد الشهادة الرسمية باسمك المسجل في الملف الشخصي):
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

            {/* Sync / Firestore Progress / Certificate Load Errors */}
            {(progressSyncStatus === 'error' || progressSyncError) && (
              <div
                role="alert"
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 rounded-xl border border-red-600/60 bg-red-950/40 p-3.5 text-xs text-red-100"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-red-200">فشل مزامنة التقدم مع Firestore</strong>
                      {progressSyncErrorInfo?.code && (
                        <span
                          dir="ltr"
                          className="rounded bg-red-900/70 border border-red-700 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-red-200"
                        >
                          {progressSyncErrorInfo.code}
                        </span>
                      )}
                    </div>
                    <p className="leading-relaxed">
                      {progressSyncErrorInfo?.arabicReason || progressSyncError}
                    </p>
                    {progressSyncErrorInfo?.rawMessage && (
                      <p dir="ltr" className="font-mono-tech text-[10px] text-red-300/80 break-all">
                        {progressSyncErrorInfo.rawMessage}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSyncProgressNow()}
                  className="rounded-lg border border-red-500/60 bg-[#0B111A] px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-950/60 shrink-0 cursor-pointer"
                >
                  إعادة المزامنة
                </button>
              </div>
            )}

            {userProfile?.certificateId && (certificateLoading || profileLoading) && !certificateRecord && (
              <div className="flex items-center gap-2 rounded-xl border border-sky-700/60 bg-sky-950/30 p-3.5 text-xs text-sky-100">
                <Loader2 className="h-4 w-4 animate-spin text-sky-400 shrink-0" />
                <span>جاري تحميل بيانات الشهادة الرسمية ({userProfile.certificateId}) من Firestore...</span>
              </div>
            )}

            {certificateError && (
              <div className="flex items-start justify-between gap-2 rounded-xl border border-red-600/60 bg-red-950/40 p-3.5 text-xs text-red-100">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{certificateError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshProfile()}
                  className="rounded-lg border border-red-500/60 bg-[#0B111A] px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-950/60 shrink-0 cursor-pointer"
                >
                  إعادة التحميل
                </button>
              </div>
            )}

            {/* Official Issuance Checklist (✓ / ✗ + Exact Firestore Values + Clear Lock Reason + Atomic Issue Button) */}
            {!eligibility.certificateUnlocked && (
              <div
                className={`rounded-xl border p-4 space-y-3.5 ${
                  eligibility.allConditionsMet
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : 'border-amber-600/50 bg-amber-950/25'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {eligibility.allConditionsMet ? (
                      <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Lock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="text-xs leading-relaxed">
                      <strong
                        className={`block text-sm mb-0.5 ${
                          eligibility.allConditionsMet ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {eligibility.allConditionsMet
                          ? 'جميع شروط الإصدار مستوفاة في Firestore — الشهادة جاهزة للإصدار'
                          : 'شروط الإصدار (تُحسب من مستند progress/{uid} في Firestore فقط)'}
                      </strong>

                      {!eligibility.allConditionsMet && eligibility.unmetReasons.length > 0 ? (
                        <div className="mt-1 space-y-1 text-amber-100">
                          <span className="font-bold text-amber-200">سبب القفل الحالي:</span>
                          <ul className="list-disc pr-4 space-y-0.5 text-[11px]">
                            {eligibility.unmetReasons.map((reason, idx) => (
                              <li key={idx}>{reason}</li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <span className="text-emerald-100">
                          تم التحقق من استيفاء جميع شروط قواعد Firestore في حسابك. اضغط «إصدار
                          الشهادة» لإنشاء السجل الرسمي وربطه بحسابك في معاملة ذرّية واحدة.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Detailed ✓ / ✗ Conditions Table */}
                <div className="space-y-1.5 text-xs">
                  {[
                    {
                      label: '1. تسجيل الدخول بحساب Firebase',
                      ok: eligibility.isSignedIn,
                      value: eligibility.isSignedIn
                        ? user?.email || 'تم تسجيل الدخول'
                        : 'غير مسجل',
                    },
                    {
                      label: '2. اكتمال بيانات التسجيل (users/{uid})',
                      ok: eligibility.isProfileComplete,
                      value: eligibility.isProfileComplete
                        ? `${userProfile?.fullName} — ${userProfile?.state}`
                        : eligibility.isSignedIn
                        ? 'بيانات الملف ناقصة'
                        : 'بانتظار تسجيل الدخول',
                    },
                    {
                      label: '3. حفظ التقدم في Firestore (progress/{uid})',
                      ok: eligibility.hasRemoteProgress && progressSyncStatus !== 'error',
                      value: !eligibility.isSignedIn
                        ? 'بانتظار تسجيل الدخول'
                        : progressSyncStatus === 'error'
                        ? `فشل (${progressSyncErrorInfo?.code || 'error'})`
                        : progressSyncStatus === 'syncing' || progressSyncPending || remoteProgressLoading
                        ? eligibility.hasRemoteProgress
                          ? 'جاري تحديث المزامنة...'
                          : 'جاري المزامنة...'
                        : progressSyncStatus === 'synced' && eligibility.hasRemoteProgress
                        ? 'متزامن ✓'
                        : eligibility.hasRemoteProgress
                        ? 'متزامن ✓'
                        : 'غير موجود بعد (سيُحفظ عند الضغط)',
                    },
                    {
                      label: '4. خلو السجل من شهادة سابقة (certificateId فارغ)',
                      ok: eligibility.isCertSlotAvailable,
                      value: !eligibility.isSignedIn
                        ? 'بانتظار تسجيل الدخول'
                        : eligibility.currentCertId
                        ? `صادر برقم ${eligibility.currentCertId}`
                        : eligibility.isCertSlotAvailable
                        ? 'فارغ وجاهز للإصدار'
                        : 'يتطلب إكمال الملف الشخصي',
                    },
                    {
                      label: '5. اجتياز 5 سيناريوهات محاكاة بنسبة 80% فأكثر',
                      ok: eligibility.allScenariosPassed,
                      value: `${eligibility.passedScenariosCount} / 5 مجتازة`,
                    },
                    {
                      label: '6. متوسط المحاكاة 80% فأكثر (scorePct ≥ 80)',
                      ok: eligibility.avgScorePassed && eligibility.scorePctValidForCert,
                      value: `${eligibility.simulatorAvgScore}% (المطلوب ≥ 80%)`,
                    },
                    {
                      label: '7. اختبار الفصل الأخير (الفصل 10) بنسبة 60% فأكثر',
                      ok: eligibility.finalExamPassed,
                      value:
                        eligibility.finalExamScore !== null
                          ? `${eligibility.finalExamScore}% (المطلوب ≥ 60%)`
                          : 'لم يُقدّم بعد',
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                        item.ok
                          ? 'border-emerald-800/60 bg-emerald-950/25'
                          : 'border-slate-800 bg-[#0B111A]/85'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-bold ${
                            item.ok
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-red-500/20 text-red-400'
                          }`}
                        >
                          {item.ok ? '✓' : '✗'}
                        </span>
                        <span className="font-semibold text-slate-200">{item.label}</span>
                      </div>
                      <span
                        className={`font-mono-tech font-bold tabular-nums ${
                          item.ok ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Per-Scenario Breakdown from Firestore progress/{uid} */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-300">
                    نتيجة كل سيناريو في مستند Firestore (المطلوب ≥ 80% لكل سيناريو):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {SIMULATOR_SCENARIOS.map((sc) => {
                      const score = eligibility.scenarioScoresById[sc.id];
                      const passed = (score ?? 0) >= 80;
                      return (
                        <div
                          key={sc.id}
                          className="flex items-center justify-between rounded-md border border-slate-800 bg-[#0B111A]/80 px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-bold shrink-0 ${
                                passed ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {passed ? '✓' : '✗'}
                            </span>
                            <span className="truncate text-slate-200">{sc.shortTitle}</span>
                          </div>
                          <span
                            className={`font-mono-tech font-bold tabular-nums shrink-0 mr-2 ${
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
                </div>

                {/* Explicit Atomic Issue Certificate Button + Visible Disabled Reason + Live Sync Status */}
                <div className="relative z-20 pointer-events-auto space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={issuingBusy || !eligibility.canAttemptIssue}
                      onClick={() => void handleIssueCertificate()}
                      className={`relative z-20 pointer-events-auto inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs sm:text-sm font-extrabold shadow-lg transition-colors ${
                        issuingBusy || !eligibility.canAttemptIssue
                          ? 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
                          : 'bg-[#007229] text-white shadow-emerald-950/60 hover:bg-[#008b3d] cursor-pointer'
                      }`}
                    >
                      {issuingBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Award className="h-4 w-4 text-amber-300" />
                      )}
                      <span>
                        {issuingBusy ? 'جاري إصدار الشهادة...' : 'إصدار الشهادة'}
                      </span>
                    </button>

                    {!eligibility.allScenariosPassed && (
                      <button
                        type="button"
                        onClick={onGoToSimulator}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#007229] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
                      >
                        <Plane className="h-3.5 w-3.5" />
                        <span>الانتقال إلى محاكاة الطيران</span>
                      </button>
                    )}

                    {!eligibility.finalExamPassed && (
                      <button
                        type="button"
                        onClick={() => onOpenLesson(10)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-600/70 bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-900/60 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>فتح الاختبار النهائي (الفصل 10)</span>
                      </button>
                    )}

                    {(!user || !eligibility.isProfileComplete) && (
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
                            <span>إكمال بيانات التسجيل</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Exact disabled reason directly under the button */}
                  {!eligibility.canAttemptIssue && eligibility.issueDisabledReason ? (
                    <p className="text-[11px] font-medium text-amber-300 leading-relaxed">
                      <strong>سبب تعطيل زر الإصدار:</strong> {eligibility.issueDisabledReason}
                    </p>
                  ) : (
                    <p className="text-[11px] font-medium text-emerald-300 leading-relaxed">
                      الزر مفعّل: عند الضغط سيتم جلب مستندات Firestore مباشرة (getDoc)، التحقق من الشروط، ثم إصدار الشهادة وربطها ذرّياً (writeBatch).
                    </p>
                  )}

                  {/* Explicit Live Firestore Sync Status Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B111A]/90 px-3 py-2 text-[11px]">
                    <span className="text-slate-300 font-semibold">
                      حالة المزامنة مع Firestore:
                    </span>
                    <span
                      className={`font-mono-tech font-bold ${
                        !eligibility.isSignedIn
                          ? 'text-slate-400'
                          : progressSyncStatus === 'error'
                          ? 'text-red-400'
                          : progressSyncStatus === 'syncing' || progressSyncPending
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {!eligibility.isSignedIn
                        ? 'بانتظار تسجيل الدخول'
                        : progressSyncStatus === 'error'
                        ? `فشل (${progressSyncErrorInfo?.code || 'unknown'})`
                        : progressSyncStatus === 'syncing' || progressSyncPending
                        ? 'جاري'
                        : 'متزامن ✓'}
                    </span>
                  </div>
                </div>

                {/* Real Firestore Issuance Error Code & Arabic Explanation */}
                {issueError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/70 bg-red-950/50 p-3.5 text-xs text-red-100 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-red-200">
                        <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                        <span>فشل إصدار الشهادة في Firestore</span>
                      </span>
                      <span
                        dir="ltr"
                        className="rounded bg-red-900/70 border border-red-700 px-2 py-0.5 font-mono-tech text-[11px] font-bold text-red-200"
                      >
                        {issueError.code}
                      </span>
                    </div>
                    <p className="leading-relaxed text-red-100">{issueError.arabicReason}</p>
                    {issueError.rawMessage && (
                      <p dir="ltr" className="font-mono-tech text-[10px] text-red-300/80 break-all">
                        {issueError.rawMessage}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {issueSuccessMsg && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-500/70 bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-100"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{issueSuccessMsg}</span>
              </div>
            )}

            {/* Visual Certificate Card (hex-only palette for html2canvas compatibility + locked watermark preview) */}
            <div
              ref={certificateCardRef}
              className="relative overflow-hidden rounded-xl border p-6 sm:p-8 text-center"
              style={{
                backgroundColor: '#0B1220',
                borderColor: eligibility.certificateUnlocked ? '#059669' : '#334155',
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
              {!eligibility.certificateUnlocked && (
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
                      مقفلة حتى استيفاء شروط Firestore والإصدار الرسمي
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

              {!eligibility.certificateUnlocked ? (
                <div
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-bold"
                  style={{
                    borderColor: 'rgba(251, 191, 36, 0.45)',
                    backgroundColor: 'rgba(120, 53, 15, 0.35)',
                    color: '#FDE68A',
                  }}
                >
                  <Lock className="h-3 w-3" />
                  <span>نموذج معاينة مقفل — بانتظار الإصدار الرسمي</span>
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

              {eligibility.certificateUnlocked && certificateRecord ? (
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: '#CBD5E1' }}>
                  لاجتيازه مهام التدريب الخمسة في{' '}
                  <strong style={{ color: '#FFFFFF' }}>مختبر بيرقدار أقنجي التفاعلي</strong> بتقييم
                  محاكاة{' '}
                  <span
                    className="font-mono-tech font-bold tabular-nums"
                    style={{ color: '#FFFFFF' }}
                  >
                    {certificateRecord.scorePct}%
                  </span>{' '}
                  ونسبة إنجاز كلية{' '}
                  <span
                    className="font-mono-tech font-bold tabular-nums"
                    style={{ color: '#FFFFFF' }}
                  >
                    {userProfile?.overallScore ?? eligibility.overallPct}%
                  </span>
                  .
                </p>
              ) : (
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: '#94A3B8' }}>
                  نموذج معاينة — تُصدر الشهادة المعتمدة برقم فريد ورمز تحقق QR فور استيفاء شروط
                  Firestore والضغط على زر «إصدار الشهادة».
                </p>
              )}

              {/* Official Certificate ID & Scannable QR Code (loaded strictly from Firestore certificates/{certId}) */}
              {eligibility.certificateUnlocked && certificateRecord && activeCertId ? (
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
                      {certificateRecord.certId}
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
                  {eligibility.certificateUnlocked ? 'تاريخ الإصدار: ' : 'حالة الشهادة: '}
                  <strong style={{ color: '#E2E8F0' }}>
                    {eligibility.certificateUnlocked && certificateRecord
                      ? certificateRecord.issuedDateLabel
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
                  disabled={!eligibility.certificateUnlocked || actionBusy !== null}
                  title={
                    eligibility.certificateUnlocked
                      ? 'تحميل الشهادة كصورة PNG عالية الدقة'
                      : 'يُفعّل بعد إصدار الشهادة في Firestore'
                  }
                  onClick={() => void handleDownloadCertificatePng()}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors ${
                    eligibility.certificateUnlocked && actionBusy === null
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
                  disabled={!eligibility.certificateUnlocked || actionBusy !== null}
                  title={
                    eligibility.certificateUnlocked
                      ? 'تحميل الشهادة كملف PDF (A4 أفقي)'
                      : 'يُفعّل بعد إصدار الشهادة في Firestore'
                  }
                  onClick={() => void handleDownloadCertificatePdf()}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors ${
                    eligibility.certificateUnlocked && actionBusy === null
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
                  disabled={!eligibility.certificateUnlocked || actionBusy !== null}
                  title={
                    eligibility.certificateUnlocked
                      ? 'طباعة الشهادة (A4 أفقي)'
                      : 'يُفعّل بعد إصدار الشهادة في Firestore'
                  }
                  onClick={() => void handlePrintCertificate()}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors ${
                    eligibility.certificateUnlocked && actionBusy === null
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
              سجل محاولات المحاكاة (
              {eligibility.isSignedIn
                ? eligibility.passedScenariosCount
                : localPracticeMetrics.passedScenariosCount}
              /5 مجتازة)
            </h3>
            {(eligibility.isSignedIn
              ? remoteProgress?.simulatorAttempts ?? []
              : progress.simulatorAttempts ?? []
            ).length === 0 ? (
              <p className="text-xs text-slate-400">
                لا توجد محاولات مسجلة بعد. ابدأ بأول مهمة في تبويب «محاكاة الطيران».
              </p>
            ) : (
              <div className="space-y-2">
                {(eligibility.isSignedIn
                  ? remoteProgress?.simulatorAttempts ?? []
                  : progress.simulatorAttempts ?? []
                )
                  .slice(0, 6)
                  .map((att) => (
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
                const cp = eligibility.isSignedIn
                  ? remoteProgress?.chapters?.[String(lesson.id)]
                  : progress.chapters[lesson.id];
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
