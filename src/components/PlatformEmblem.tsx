import React, { useRef } from 'react';
import { Upload } from 'lucide-react';

interface PlatformEmblemProps {
  avatarUrl?: string | null;
  onUploadAvatar?: (dataUrl: string | null) => void;
  size?: 'sm' | 'lg';
  allowUpload?: boolean;
}

export const PlatformEmblem: React.FC<PlatformEmblemProps> = ({
  avatarUrl,
  onUploadAvatar,
  size = 'sm',
  allowUpload = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadAvatar) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadAvatar(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (size === 'sm') {
    return (
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative h-9 w-9 overflow-hidden rounded-lg border border-slate-700 bg-[#131C29] shrink-0">
          {/* Sudan Flag Geometric Ribbon Top Edge */}
          <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
            <rect width="36" height="36" fill="#0F172A" />
            <rect x="0" y="0" width="36" height="4" fill="#D21034" />
            <rect x="0" y="4" width="36" height="4" fill="#F8FAFC" />
            <rect x="0" y="8" width="36" height="4" fill="#070A0F" />
            <polygon points="36,0 24,6 36,12" fill="#007229" />
            {!avatarUrl && (
              <g transform="translate(18 24)">
                <path
                  d="M0 -8 L2 -2 L13 1 L13 3.5 L2 2 L1.5 7.5 L5 9.5 L5 11 L0 9.5 L-5 11 L-5 9.5 L-1.5 7.5 L-2 2 L-13 3.5 L-13 1 L-2 -2 Z"
                  fill="#E2E8F0"
                />
                <circle cx="-5.5" cy="1" r="1.2" fill="#008B3D" />
                <circle cx="5.5" cy="1" r="1.2" fill="#008B3D" />
              </g>
            )}
          </svg>
          {avatarUrl && (
            <img
              src={avatarUrl}
              alt="شعار المطور معاوية إسماعيل إبراهيم"
              referrerPolicy="no-referrer"
              className="absolute bottom-0 inset-x-0 h-6 w-full object-cover object-top"
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-800 bg-[#131C29] p-4">
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-[#0B111A]">
        {/* Integrated Sudan Flag Frame + Developer Emblem */}
        <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
          <rect width="80" height="80" fill="#0B111A" />
          <rect x="0" y="0" width="80" height="6" fill="#D21034" />
          <rect x="0" y="6" width="80" height="6" fill="#F8FAFC" />
          <rect x="0" y="12" width="80" height="6" fill="#070A0F" />
          <polygon points="80,0 56,9 80,18" fill="#007229" />
          {!avatarUrl && (
            <g>
              <circle cx="40" cy="43" r="13" fill="#1E293B" stroke="#334155" strokeWidth="1.5" />
              <path
                d="M19 72 C20 59, 60 59, 61 72"
                fill="#1E293B"
                stroke="#334155"
                strokeWidth="1.5"
              />
              <text
                x="40"
                y="48"
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="12"
                fontWeight="700"
                fontFamily="Cairo, sans-serif"
              >
                م إ
              </text>
            </g>
          )}
        </svg>
        {avatarUrl && (
          <img
            src={avatarUrl}
            alt="صورة المطور معاوية إسماعيل إبراهيم"
            referrerPolicy="no-referrer"
            className="absolute bottom-0 inset-x-0 h-[62px] w-full object-cover object-top"
          />
        )}
      </div>

      <div className="flex-1 text-center sm:text-right">
        <div className="text-xs text-slate-400">هوية المنصة والتطوير الهندسي</div>
        <div className="font-display text-base font-bold text-white mt-0.5">
          معاوية إسماعيل إبراهيم
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          مؤسس ومطور منصة شباب السودان التقنية — دمج الهوية السودانية مع تعليم هندسة الطيران التفاعلي.
        </p>

        {allowUpload && onUploadAvatar && (
          <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{avatarUrl ? 'تغيير صورة المطور في الشعار' : 'إضافة صورة المطور للشعار'}</span>
            </button>
            {avatarUrl && (
              <button
                type="button"
                onClick={() => onUploadAvatar(null)}
                className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                استعادة الرمز الافتراضي
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
