import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useFirebase } from '../contexts/FirebaseContext';
import { ALL_LESSONS } from '../data/lessons';
import { db } from '../firebase';
import {
  ChapterProgress,
  SimulatorAttempt,
  SimulatorScenarioId,
  StudentProgressState,
} from '../types/curriculum';

const STORAGE_KEY = 'sudan_tech_akinci_lab_progress_v1';
const REQUIRED_SCENARIOS: SimulatorScenarioId[] = [
  'takeoff',
  'cruise',
  'turn',
  'fault_rtl',
  'landing',
];

const DEFAULT_STATE: StudentProgressState = {
  studentName: '',
  developerAvatarDataUrl: null,
  chapters: {},
  simulatorCompleted: false,
  simulatorScenarios: {},
  simulatorAttempts: [],
  lastVisitedLessonId: 1,
  updatedAt: new Date().toISOString(),
};

function loadInitialProgress(): StudentProgressState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<StudentProgressState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      chapters: parsed.chapters ?? {},
      simulatorScenarios: parsed.simulatorScenarios ?? {},
      simulatorAttempts: Array.isArray(parsed.simulatorAttempts) ? parsed.simulatorAttempts : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') {
      try {
        return fn.call(val);
      } catch {
        return 0;
      }
    }
  }
  return 0;
}

export function computeProgressMetrics(state: StudentProgressState) {
  let completedChapters = 0;
  let totalStepsDone = 0;
  let totalStepsAll = 0;

  ALL_LESSONS.forEach((lesson) => {
    totalStepsAll += lesson.steps.length;
    const cp = state.chapters[lesson.id];
    if (!cp) return;
    totalStepsDone += cp.completedStepIds?.length ?? 0;
    if (cp.quizSubmitted && (cp.quizScore ?? 0) >= 60) {
      completedChapters += 1;
    }
  });

  const scenarioScores = REQUIRED_SCENARIOS.map(
    (id) => state.simulatorScenarios?.[id] ?? 0
  );
  const passedScenariosCount = scenarioScores.filter((s) => s >= 80).length;
  const completedCount = scenarioScores.filter((s) => s > 0).length;
  const simulatorAvgScore =
    completedCount > 0
      ? Math.round(scenarioScores.reduce((a, b) => a + b, 0) / REQUIRED_SCENARIOS.length)
      : 0;

  const ch10 = state.chapters[10];
  const finalExamScore = ch10?.quizSubmitted ? (ch10.quizScore ?? null) : null;
  const finalExamPassed = Boolean(ch10?.quizSubmitted && (ch10.quizScore ?? 0) >= 60);

  const overallPct = Math.min(
    100,
    Math.round(
      ((completedChapters / ALL_LESSONS.length) * 0.5 +
        (totalStepsAll > 0 ? totalStepsDone / totalStepsAll : 0) * 0.15 +
        (passedScenariosCount / REQUIRED_SCENARIOS.length) * 0.35) *
        100
    )
  );

  return {
    overallPct,
    simulatorAvgScore,
    passedScenariosCount,
    finalExamScore,
    finalExamPassed,
    eligibleForCertificate:
      passedScenariosCount === REQUIRED_SCENARIOS.length &&
      simulatorAvgScore >= 80 &&
      finalExamPassed,
  };
}

function mergeProgressStates(
  local: StudentProgressState,
  remote: Partial<StudentProgressState> | null,
  hasLocalActivity: boolean
): StudentProgressState {
  if (!remote) return local;

  const mergedChapters: Record<number, ChapterProgress> = { ...(remote.chapters ?? {}) };
  Object.entries(local.chapters ?? {}).forEach(([k, localCp]) => {
    const lessonId = Number(k);
    const remoteCp = mergedChapters[lessonId];
    if (!remoteCp) {
      mergedChapters[lessonId] = localCp;
      return;
    }
    const mergedSteps = Array.from(
      new Set([...(remoteCp.completedStepIds ?? []), ...(localCp.completedStepIds ?? [])])
    );
    const localScore = localCp.quizScore ?? -1;
    const remoteScore = remoteCp.quizScore ?? -1;
    const useLocalQuiz = localScore > remoteScore;
    mergedChapters[lessonId] = {
      completedStepIds: mergedSteps,
      quizAnswers: useLocalQuiz
        ? { ...(remoteCp.quizAnswers ?? {}), ...(localCp.quizAnswers ?? {}) }
        : { ...(localCp.quizAnswers ?? {}), ...(remoteCp.quizAnswers ?? {}) },
      quizScore: Math.max(localScore, remoteScore) >= 0 ? Math.max(localScore, remoteScore) : null,
      quizSubmitted: Boolean(remoteCp.quizSubmitted || localCp.quizSubmitted),
    };
  });

  const mergedScenarios: Partial<Record<SimulatorScenarioId, number>> = {
    ...(remote.simulatorScenarios ?? {}),
  };
  REQUIRED_SCENARIOS.forEach((id) => {
    const lVal = local.simulatorScenarios?.[id];
    const rVal = mergedScenarios[id];
    if (lVal !== undefined || rVal !== undefined) {
      mergedScenarios[id] = Math.max(lVal ?? 0, rVal ?? 0);
    }
  });

  const seenAttempts = new Set<string>();
  const combinedAttempts: SimulatorAttempt[] = [];
  [...(local.simulatorAttempts ?? []), ...(remote.simulatorAttempts ?? [])]
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .forEach((att) => {
      if (att && att.id && !seenAttempts.has(att.id)) {
        seenAttempts.add(att.id);
        combinedAttempts.push(att);
      }
    });

  const remoteLesson =
    typeof remote.lastVisitedLessonId === 'number' ? remote.lastVisitedLessonId : 1;
  const localLesson =
    typeof local.lastVisitedLessonId === 'number' ? local.lastVisitedLessonId : 1;

  const remoteTime = toMillis((remote as { updatedAt?: unknown }).updatedAt);
  const localTime = toMillis(local.updatedAt);
  const resolvedLessonId =
    hasLocalActivity && (localTime >= remoteTime || remoteLesson === 1) && localLesson > 1
      ? localLesson
      : remoteLesson || localLesson || 1;

  return {
    studentName: local.studentName || remote.studentName || '',
    developerAvatarDataUrl: local.developerAvatarDataUrl ?? null,
    chapters: mergedChapters,
    simulatorCompleted: Boolean(local.simulatorCompleted || remote.simulatorCompleted),
    simulatorScenarios: mergedScenarios,
    simulatorAttempts: combinedAttempts.slice(0, 12),
    lastVisitedLessonId: Math.min(10, Math.max(1, resolvedLessonId)),
    updatedAt: new Date().toISOString(),
  };
}

export function useProgress() {
  const [progress, setProgress] = useState<StudentProgressState>(loadInitialProgress);
  const { user, authReady, userProfile, certificateRecord, issueCertificateAtomic } = useFirebase();

  const syncedUidRef = useRef<string | null>(null);
  const wasSignedInRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>('');
  const issuingCertRef = useRef(false);

  // Persist local cache for offline & guest browsing
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Storage quota fallback silently ignored
    }
  }, [progress]);

  // Build blueprint-compliant Firestore progress payload
  const buildRemotePayload = useCallback(
    (uid: string, state: StudentProgressState, migratedFromLocal: boolean) => {
      const metrics = computeProgressMetrics(state);
      const compactChapters: Record<string, ChapterProgress> = {};
      Object.entries(state.chapters ?? {}).slice(0, 12).forEach(([k, v]) => {
        compactChapters[String(k)] = {
          completedStepIds: (v.completedStepIds ?? []).slice(0, 30),
          quizAnswers: v.quizAnswers ?? {},
          quizScore: v.quizScore ?? null,
          quizSubmitted: Boolean(v.quizSubmitted),
        };
      });

      const compactScenarios: Record<string, number> = {};
      REQUIRED_SCENARIOS.forEach((id) => {
        const val = state.simulatorScenarios?.[id];
        if (typeof val === 'number') {
          compactScenarios[id] = Math.max(0, Math.min(100, Math.round(val)));
        }
      });

      return {
        uid,
        studentName: (state.studentName || userProfile?.fullName || '').trim().slice(0, 100),
        chapters: compactChapters,
        simulatorCompleted: Boolean(state.simulatorCompleted),
        simulatorScenarios: compactScenarios,
        simulatorAttempts: (state.simulatorAttempts ?? []).slice(0, 12),
        overallPct: metrics.overallPct,
        simulatorAvgScore: metrics.simulatorAvgScore,
        passedScenariosCount: metrics.passedScenariosCount,
        lastVisitedLessonId: Math.min(10, Math.max(1, state.lastVisitedLessonId || 1)),
        migratedFromLocal,
      };
    },
    [userProfile?.fullName]
  );

  // One-time load & local-data migration when user signs in, plus clean reset on explicit sign-out
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      syncedUidRef.current = null;
      lastSavedSignatureRef.current = '';
      if (wasSignedInRef.current) {
        wasSignedInRef.current = false;
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        setProgress({
          ...DEFAULT_STATE,
          updatedAt: new Date().toISOString(),
        });
      }
      return;
    }

    wasSignedInRef.current = true;
    if (syncedUidRef.current === user.uid) return;

    let cancelled = false;
    const syncInitial = async () => {
      const uid = user.uid;
      try {
        const snap = await getDoc(doc(db, 'progress', uid));
        if (cancelled) return;

        const remoteData = snap.exists() ? (snap.data() as Partial<StudentProgressState>) : null;
        const localSnapshot = loadInitialProgress();
        const hasLocalWork =
          Object.keys(localSnapshot.chapters).length > 0 ||
          Object.keys(localSnapshot.simulatorScenarios).length > 0 ||
          localSnapshot.simulatorAttempts.length > 0;
        const hasLocalActivity = hasLocalWork || localSnapshot.lastVisitedLessonId > 1;

        const merged = mergeProgressStates(localSnapshot, remoteData, hasLocalActivity);
        if (!merged.studentName && userProfile?.fullName) {
          merged.studentName = userProfile.fullName;
        }

        syncedUidRef.current = uid;
        setProgress(merged);

        const payload = buildRemotePayload(uid, merged, hasLocalWork);
        lastSavedSignatureRef.current = JSON.stringify(payload);

        if (!snap.exists() || hasLocalActivity) {
          await setDoc(doc(db, 'progress', uid), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Initial progress sync warning:', err);
        }
      }
    };

    void syncInitial();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, userProfile?.fullName, buildRemotePayload]);

  // Debounced sync to Firestore on meaningful state changes
  useEffect(() => {
    if (!authReady || !user || syncedUidRef.current !== user.uid) return;

    const uid = user.uid;
    const payload = buildRemotePayload(uid, progress, false);
    const sig = JSON.stringify(payload);
    if (sig === lastSavedSignatureRef.current) return;

    const timer = window.setTimeout(async () => {
      try {
        lastSavedSignatureRef.current = sig;
        await setDoc(doc(db, 'progress', uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Progress sync warning:', err);
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [authReady, user, progress, buildRemotePayload]);

  // Automatic ONE-TIME Firestore certificate issuance once all 5 scenarios >= 80% & Final Exam >= 60% & profile saved
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !userProfile ||
      userProfile.certificateId ||
      certificateRecord ||
      issuingCertRef.current ||
      syncedUidRef.current !== user.uid
    ) {
      return;
    }

    const metrics = computeProgressMetrics(progress);
    if (!metrics.eligibleForCertificate) return;

    issuingCertRef.current = true;
    const runIssuance = async () => {
      const uid = user.uid;
      try {
        const payload = buildRemotePayload(uid, progress, false);
        lastSavedSignatureRef.current = JSON.stringify(payload);
        await setDoc(doc(db, 'progress', uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });

        await issueCertificateAtomic({
          studentName: progress.studentName || userProfile.fullName,
          scorePct: metrics.simulatorAvgScore,
          overallScore: metrics.overallPct,
        });
      } catch (err) {
        console.error('Auto certificate issuance error:', err);
      } finally {
        issuingCertRef.current = false;
      }
    };

    void runIssuance();
  }, [
    authReady,
    user,
    userProfile,
    certificateRecord,
    progress,
    buildRemotePayload,
    issueCertificateAtomic,
  ]);

  const setStudentName = useCallback((name: string) => {
    setProgress((prev) => ({
      ...prev,
      studentName: name,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const setDeveloperAvatar = useCallback((dataUrl: string | null) => {
    setProgress((prev) => ({
      ...prev,
      developerAvatarDataUrl: dataUrl,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const setLastVisitedLesson = useCallback((lessonId: number) => {
    setProgress((prev) => ({
      ...prev,
      lastVisitedLessonId: lessonId,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const toggleStepCompletion = useCallback((lessonId: number, stepId: string) => {
    setProgress((prev) => {
      const existing: ChapterProgress = prev.chapters[lessonId] ?? {
        completedStepIds: [],
        quizAnswers: {},
        quizScore: null,
        quizSubmitted: false,
      };
      const hasStep = existing.completedStepIds.includes(stepId);
      const nextSteps = hasStep
        ? existing.completedStepIds.filter((id) => id !== stepId)
        : [...existing.completedStepIds, stepId];
      return {
        ...prev,
        chapters: {
          ...prev.chapters,
          [lessonId]: {
            ...existing,
            completedStepIds: nextSteps,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const markStepCompleted = useCallback((lessonId: number, stepId: string) => {
    setProgress((prev) => {
      const existing: ChapterProgress = prev.chapters[lessonId] ?? {
        completedStepIds: [],
        quizAnswers: {},
        quizScore: null,
        quizSubmitted: false,
      };
      if (existing.completedStepIds.includes(stepId)) return prev;
      return {
        ...prev,
        chapters: {
          ...prev.chapters,
          [lessonId]: {
            ...existing,
            completedStepIds: [...existing.completedStepIds, stepId],
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const selectQuizAnswer = useCallback(
    (lessonId: number, questionId: string, optionIndex: number) => {
      setProgress((prev) => {
        const existing: ChapterProgress = prev.chapters[lessonId] ?? {
          completedStepIds: [],
          quizAnswers: {},
          quizScore: null,
          quizSubmitted: false,
        };
        return {
          ...prev,
          chapters: {
            ...prev.chapters,
            [lessonId]: {
              ...existing,
              quizAnswers: {
                ...existing.quizAnswers,
                [questionId]: optionIndex,
              },
              quizSubmitted: false,
            },
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const submitChapterQuiz = useCallback((lessonId: number, scorePercent: number) => {
    setProgress((prev) => {
      const existing: ChapterProgress = prev.chapters[lessonId] ?? {
        completedStepIds: [],
        quizAnswers: {},
        quizScore: null,
        quizSubmitted: false,
      };
      return {
        ...prev,
        chapters: {
          ...prev.chapters,
          [lessonId]: {
            ...existing,
            quizScore: Math.max(0, Math.min(100, Math.round(scorePercent))),
            quizSubmitted: true,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const markSimulatorCompleted = useCallback(() => {
    setProgress((prev) => {
      if (prev.simulatorCompleted) return prev;
      return {
        ...prev,
        simulatorCompleted: true,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const recordSimulatorScenario = useCallback(
    (scenarioId: SimulatorScenarioId, score: number, scenarioTitle?: string) => {
      const rounded = Math.max(65, Math.min(100, Math.round(score)));
      const stars: 1 | 2 | 3 = rounded >= 90 ? 3 : rounded >= 80 ? 2 : 1;
      const attempt: SimulatorAttempt = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        scenarioId,
        scenarioTitle: scenarioTitle ?? scenarioId,
        score: rounded,
        stars,
        passed: rounded >= 80,
        timestamp: new Date().toISOString(),
      };
      setProgress((prev) => {
        const existing = prev.simulatorScenarios?.[scenarioId] ?? 0;
        const best = Math.max(existing, rounded);
        return {
          ...prev,
          simulatorCompleted: true,
          simulatorScenarios: {
            ...(prev.simulatorScenarios ?? {}),
            [scenarioId]: best,
          },
          simulatorAttempts: [attempt, ...(prev.simulatorAttempts ?? [])].slice(0, 12),
          updatedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const resetProgress = useCallback(() => {
    setProgress({
      ...DEFAULT_STATE,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  return {
    progress,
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
  };
}
