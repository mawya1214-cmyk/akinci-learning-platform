import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Box,
  LogIn,
  Plane,
  QrCode,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { CertificateVerifyView } from './components/CertificateVerifyView';
import { CertificateView } from './components/CertificateView';
import { CivilianSimulatorView } from './components/CivilianSimulatorView';
import { LabView } from './components/LabView';
import { LessonsView } from './components/LessonsView';
import { PlatformEmblem } from './components/PlatformEmblem';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { useFirebase } from './contexts/FirebaseContext';
import { usePWAInstall } from './hooks/usePWAInstall';
import { computeProgressMetrics, useProgress } from './hooks/useProgress';

type AppTab = 'lab' | 'lessons' | 'simulator' | 'certificate' | 'verify' | 'admin';

function getInitialRoute(): { tab: AppTab; verifyId: string } {
  if (typeof window === 'undefined') return { tab: 'lab', verifyId: '' };
  const params = new URLSearchParams(window.location.search);
  const verifyParam = params.get('verify');
  if (verifyParam) {
    return { tab: 'verify', verifyId: verifyParam };
  }
  if (params.get('view') === 'admin') {
    return { tab: 'admin', verifyId: '' };
  }
  return { tab: 'lab', verifyId: '' };
}

export default function App() {
  const initialRoute = useMemo(getInitialRoute, []);
  const [activeTab, setActiveTab] = useState<AppTab>(initialRoute.tab);
  const [verifyTargetId, setVerifyTargetId] = useState<string>(initialRoute.verifyId);

  const { user, userProfile, isAdminUser, openAuthModal } = useFirebase();
  const {
    progress,
    remoteProgress,
    remoteProgressLoading,
    progressSyncPending,
    progressSyncStatus,
    progressSyncError,
    progressSyncErrorInfo,
    syncProgressNow,
    setStudentName,
    setDeveloperAvatar,
    setLastVisitedLesson,
    toggleStepCompletion,
    markStepCompleted,
    selectQuizAnswer,
    submitChapterQuiz,
    markSimulatorCompleted,
    recordSimulatorScenario,
    resetProgress,
  } = useProgress();

  const { isInstallable, isIOS } = usePWAInstall();
  const metrics = useMemo(
    () => computeProgressMetrics(user && remoteProgress ? remoteProgress : progress),
    [user, remoteProgress, progress]
  );

  const handleOpenLesson = (lessonId: number) => {
    setLastVisitedLesson(lessonId);
    setActiveTab('lessons');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToVerify = (certId?: string) => {
    setVerifyTargetId(certId ?? '');
    setActiveTab('verify');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isSimulatorTab = activeTab === 'simulator';
  const accountLabel =
    userProfile?.fullName?.split(' ')[0] || user?.displayName?.split(' ')[0] || 'حسابي';

  return (
    <div
      dir="rtl"
      className={
        isSimulatorTab
          ? 'h-[100dvh] w-full max-w-[100vw] overflow-hidden flex flex-col bg-[#0B111A] text-slate-100'
          : 'min-h-screen w-full max-w-[100vw] overflow-x-clip flex flex-col bg-[#0B111A] text-slate-100'
      }
    >
      {/* Sudan Identity Hairline Top Accent */}
      <div className="flex h-1 w-full shrink-0" aria-hidden="true">
        <div className="w-1/4 bg-[#007229]" />
        <div className="w-1/4 bg-[#D21034]" />
        <div className="w-1/4 bg-slate-100" />
        <div className="w-1/4 bg-[#070A0F]" />
      </div>

      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-40 w-full max-w-[100vw] overflow-x-hidden shrink-0 border-b border-slate-800 bg-[#0B111A] shadow-sm">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-x-2 gap-y-2 px-3 py-2 sm:px-6 sm:py-2.5">
          {/* Zone 1: Brand Mark */}
          <button
            type="button"
            onClick={() => handleSwitchTab('lab')}
            className="flex min-w-0 items-center gap-2 text-right cursor-pointer"
          >
            <PlatformEmblem avatarUrl={progress.developerAvatarDataUrl} size="sm" />
            <span className="font-display text-[13px] sm:text-lg font-extrabold tracking-tight text-white leading-tight truncate">
              منصة شباب السودان التقنية
            </span>
          </button>

          {/* Zone 2: 4 Core Navigation Links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-5 text-sm font-medium"
          >
            {[
              { id: 'lab' as const, label: 'المختبر التفاعلي' },
              { id: 'lessons' as const, label: 'المنهج التعليمي' },
              { id: 'simulator' as const, label: 'محاكاة الطيران' },
              { id: 'certificate' as const, label: 'الشهادة والتقدم' },
            ].map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    isActive
                      ? 'border-[#008B3D] text-white font-semibold'
                      : 'border-transparent text-slate-300 hover:text-white hover:border-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Verify + Account + Hidden Admin Button */}
          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2 min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => handleGoToVerify()}
              title="التحقق من صحة شهادة"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeTab === 'verify'
                  ? 'border-sky-500 bg-sky-950/60 text-sky-200'
                  : 'border-slate-700 bg-[#131C29] text-slate-300 hover:text-white'
              }`}
            >
              <QrCode className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">تحقق من شهادة</span>
            </button>

            {isAdminUser && (
              <button
                type="button"
                onClick={() => handleSwitchTab('admin')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs font-bold whitespace-nowrap cursor-pointer ${
                  activeTab === 'admin'
                    ? 'border-amber-500 bg-amber-950/70 text-amber-200'
                    : 'border-amber-700/60 bg-amber-950/30 text-amber-300 hover:bg-amber-950/50'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>إدارة الهيئة</span>
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-700/70 bg-emerald-950/40 px-2 py-1 text-[11px] sm:px-3 sm:py-1.5 sm:text-xs font-semibold text-emerald-200 hover:bg-emerald-950/70 whitespace-nowrap cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>{accountLabel}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#131C29] px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs font-semibold text-slate-100 hover:border-slate-500 hover:text-white whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sky-400" />
                  <span>تسجيل الدخول</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#007229] px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs font-semibold text-white hover:bg-[#008b3d] whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span>إنشاء حساب</span>
                </button>
              </div>
            )}

            {(isInstallable || isIOS) && <PWAInstallButton />}
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main
        className={
          isSimulatorTab
            ? 'flex-1 min-h-0 w-full max-w-[100vw] overflow-hidden pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0'
            : 'flex-1 w-full max-w-[100vw] overflow-x-hidden pb-8 md:pb-10'
        }
      >
        {activeTab === 'lab' && (
          <LabView
            onOpenLessonForPart={handleOpenLesson}
            onStartCurriculum={() => handleOpenLesson(progress.lastVisitedLessonId)}
            lastVisitedLessonId={progress.lastVisitedLessonId}
          />
        )}
        {activeTab === 'lessons' && (
          <LessonsView
            selectedLessonId={progress.lastVisitedLessonId}
            onSelectLesson={handleOpenLesson}
            progress={progress}
            onToggleStep={toggleStepCompletion}
            onMarkStepCompleted={markStepCompleted}
            onSelectQuizAnswer={selectQuizAnswer}
            onSubmitQuiz={submitChapterQuiz}
            onGoToSimulator={() => handleSwitchTab('simulator')}
            onGoToCertificate={() => handleSwitchTab('certificate')}
          />
        )}
        {activeTab === 'simulator' && (
          <CivilianSimulatorView
            savedScenarios={progress.simulatorScenarios ?? {}}
            recentAttempts={progress.simulatorAttempts ?? []}
            onRecordScenario={recordSimulatorScenario}
            onCompleteExperience={markSimulatorCompleted}
          />
        )}
        {activeTab === 'certificate' && (
          <CertificateView
            progress={progress}
            remoteProgress={remoteProgress}
            remoteProgressLoading={remoteProgressLoading}
            progressSyncPending={progressSyncPending}
            progressSyncStatus={progressSyncStatus}
            progressSyncError={progressSyncError}
            progressSyncErrorInfo={progressSyncErrorInfo}
            onSyncProgressNow={() => syncProgressNow()}
            onUpdateStudentName={setStudentName}
            onUpdateDeveloperAvatar={setDeveloperAvatar}
            onOpenLesson={handleOpenLesson}
            onGoToSimulator={() => handleSwitchTab('simulator')}
            onGoToVerify={handleGoToVerify}
            onResetProgress={resetProgress}
          />
        )}
        {activeTab === 'verify' && (
          <CertificateVerifyView
            initialCertId={verifyTargetId}
            onBack={() => handleSwitchTab('lab')}
          />
        )}
        {activeTab === 'admin' && <AdminDashboardView />}
      </main>

      {/* Mobile Bottom Navigation Bar (4 equal tabs across full 100% width) */}
      <nav
        aria-label="التنقل السريع على الهاتف"
        className="fixed bottom-0 left-0 right-0 w-full max-w-[100vw] z-40 grid grid-cols-4 md:hidden items-center border-t border-slate-800 bg-[#0B111A] px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        {[
          { id: 'lab' as const, label: 'المختبر', icon: Box },
          { id: 'lessons' as const, label: 'الدروس', icon: BookOpen },
          { id: 'simulator' as const, label: 'المحاكاة', icon: Plane },
          { id: 'certificate' as const, label: 'الشهادة', icon: Award },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSwitchTab(item.id)}
              className={`flex min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium cursor-pointer ${
                isActive ? 'text-emerald-400 font-bold' : 'text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Auth & Registration Modal */}
      <AuthModal
        defaultStudentName={progress.studentName}
        currentOverallScore={metrics.overallPct}
        onSyncStudentName={setStudentName}
      />

      {/* Offline Notification Banner */}
      <OfflineIndicator />

      {/* Clean Editorial Footer (hidden in locked 100dvh simulator mode) */}
      {!isSimulatorTab && (
        <footer className="border-t border-slate-800 bg-[#080D14] pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] px-4 sm:px-6 md:py-6">
          <div className="mx-auto flex max-w-[1400px] flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="font-semibold text-slate-200">منصة شباب السودان التقنية</span>
              <span aria-hidden="true">·</span>
              <span>مختبر بيرقدار أقنجي التفاعلي</span>
              <span aria-hidden="true">·</span>
              <span>تطوير: معاوية إسماعيل إبراهيم</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleGoToVerify()}
                className="text-sky-400 hover:underline cursor-pointer"
              >
                التحقق من شهادة
              </button>
            </div>
            <div className="text-center sm:text-left">
              تعليم عربي مجاني ومفتوح — النماذج ثلاثية الأبعاد لغرض التوضيح العلمي ولا تمثل مخططات
              تشغيلية
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
