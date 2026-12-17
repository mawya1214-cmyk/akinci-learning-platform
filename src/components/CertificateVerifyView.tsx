import React, { useCallback, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  QrCode,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { CERT_ID_REGEX } from '../config/admin';
import { db } from '../firebase';
import { CertificateRecord } from '../types/curriculum';

interface CertificateVerifyViewProps {
  initialCertId?: string;
  onBack?: () => void;
}

function extractCertId(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  const match = trimmed.match(/SYEA-2026-[A-Z0-9]{6}/);
  return match ? match[0] : trimmed;
}

export const CertificateVerifyView: React.FC<CertificateVerifyViewProps> = ({
  initialCertId = '',
  onBack,
}) => {
  const [queryText, setQueryText] = useState(initialCertId);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CertificateRecord | null>(null);
  const [statusMsg, setStatusMsg] = useState<'idle' | 'valid' | 'not_found' | 'invalid_format' | 'error'>('idle');
  const [scanError, setScanError] = useState<string | null>(null);

  const runVerify = useCallback(async (rawInput: string) => {
    const cleanId = extractCertId(rawInput);
    setQueryText(cleanId);
    setScanError(null);

    if (!CERT_ID_REGEX.test(cleanId)) {
      setResult(null);
      setStatusMsg('invalid_format');
      return;
    }

    setLoading(true);
    setStatusMsg('idle');
    try {
      const snap = await getDoc(doc(db, 'certificates', cleanId));
      if (!snap.exists()) {
        setResult(null);
        setStatusMsg('not_found');
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      if (raw.status === 'valid') {
        setResult({
          certId: String(raw.certId ?? cleanId),
          studentName: String(raw.studentName ?? ''),
          scorePct: Number(raw.scorePct ?? 0),
          issuedDateLabel: String(raw.issuedDateLabel ?? ''),
          status: 'valid',
        });
        setStatusMsg('valid');
      } else {
        setResult(null);
        setStatusMsg('not_found');
      }
    } catch {
      setResult(null);
      setStatusMsg('error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCertId && CERT_ID_REGEX.test(extractCertId(initialCertId))) {
      void runVerify(initialCertId);
    }
  }, [initialCertId, runVerify]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(queryText);
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);

    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats: string[] }) => {
          detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;

    if (!BarcodeDetectorCtor) {
      setScanError(
        'متصفحك لا يدعم قراءة QR مباشرة من الصورة؛ امسح الرمز بكاميرا الهاتف أو أدخل رقم الشهادة يدوياً.'
      );
      return;
    }

    try {
      const bmp = await createImageBitmap(file);
      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const codes = await detector.detect(bmp);
      if (codes.length > 0 && codes[0].rawValue) {
        await runVerify(codes[0].rawValue);
      } else {
        setScanError('لم يتم العثور على رمز QR واضح في الصورة المحددة.');
      }
    } catch {
      setScanError('تعذر قراءة رمز QR من الصورة. تأكد من وضوح الرمز أو أدخل الرقم يدوياً.');
    }
  };

  return (
    <section className="mx-auto max-w-[820px] px-4 py-8 sm:px-6 space-y-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة إلى المنصة</span>
        </button>
      )}

      <div className="rounded-2xl border border-slate-800 bg-[#131C29] p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2 border-b border-slate-800 pb-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-600/50 bg-emerald-950/40">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="text-xs font-bold text-amber-300">الهيئة السودانية لتمكين الشباب</div>
          <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
            التحقق من صحة شهادة
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            أدخل رقم الشهادة أو امسح رمز الاستجابة السريعة (QR) للتحقق الفوري دون الحاجة لتسجيل
            الدخول.
          </p>
        </div>

        {/* Lookup Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <QrCode className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                dir="ltr"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="SYEA-2026-XXXXXX"
                className="w-full rounded-xl border border-slate-700 bg-[#0B111A] py-3 pr-10 pl-4 text-center font-mono-tech text-sm font-bold tracking-wider text-white placeholder:text-slate-500 focus:border-[#008B3D] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#007229] px-6 py-3 text-sm font-bold text-white hover:bg-[#008b3d] disabled:opacity-60 cursor-pointer shrink-0"
            >
              <Search className="h-4 w-4" />
              <span>{loading ? 'جاري التحقق...' : 'تحقق الآن'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-1.5 text-slate-300 hover:border-slate-500 cursor-pointer">
              <Camera className="h-3.5 w-3.5 text-sky-400" />
              <span>مسح رمز QR من صورة</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleQrImageUpload}
                className="hidden"
              />
            </label>
            <span className="text-[11px] text-slate-500">
              صيغة الرقم المعتمدة: SYEA-2026-XXXXXX
            </span>
          </div>
        </form>

        {scanError && (
          <div className="rounded-lg border border-amber-600/60 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-100">
            {scanError}
          </div>
        )}

        {/* Verification Results */}
        {statusMsg === 'valid' && result && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/70 bg-emerald-950/35 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 border-b border-emerald-800/60 pb-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-display text-lg font-extrabold text-emerald-300">
                    شهادة صحيحة ومعتمدة
                  </div>
                  <div className="text-[11px] text-emerald-200/80">
                    تم التحقق من السجل الرسمي على خادم المنصة
                  </div>
                </div>
              </div>
              <Award className="h-8 w-8 text-amber-300 shrink-0" />
            </div>

            {/* Strictly Non-PII Verification Details Only */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-3">
                <div className="text-[11px] text-slate-400">اسم المتدرب</div>
                <div className="mt-1 font-display text-sm font-bold text-white">
                  {result.studentName}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-3">
                <div className="text-[11px] text-slate-400">تاريخ الإصدار</div>
                <div className="mt-1 text-sm font-semibold text-slate-100">
                  {result.issuedDateLabel}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-3">
                <div className="text-[11px] text-slate-400">النسبة المحققة</div>
                <div className="mt-1 font-mono-tech text-lg font-bold text-emerald-400 tabular-nums">
                  {result.scorePct}%
                </div>
              </div>
            </div>

            <div className="text-center font-mono-tech text-xs text-slate-300">
              رقم الشهادة: <strong className="text-white">{result.certId}</strong>
            </div>
          </div>
        )}

        {statusMsg === 'not_found' && (
          <div className="flex items-center gap-3 rounded-xl border border-red-600/60 bg-red-950/40 p-4 text-xs text-red-100">
            <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
            <div>
              <strong className="block text-sm text-red-200">لم يتم العثور على شهادة بهذا الرقم</strong>
              <span>تأكد من كتابة رقم الشهادة كاملاً (مثال: SYEA-2026-AB12CD).</span>
            </div>
          </div>
        )}

        {statusMsg === 'invalid_format' && (
          <div className="flex items-center gap-3 rounded-xl border border-amber-600/60 bg-amber-950/40 p-4 text-xs text-amber-100">
            <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />
            <span>صيغة رقم الشهادة غير صحيحة. يجب أن تبدأ بـ SYEA-2026- متبوعة بستة أحرف أو أرقام.</span>
          </div>
        )}

        {statusMsg === 'error' && (
          <div className="flex items-center gap-3 rounded-xl border border-red-600/60 bg-red-950/40 p-4 text-xs text-red-100">
            <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
            <span>تعذر الاتصال بالخادم حالياً للتحقق من الشهادة. حاول لاحقاً.</span>
          </div>
        )}
      </div>
    </section>
  );
};
