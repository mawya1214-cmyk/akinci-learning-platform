import { useCallback, useEffect, useRef, useState } from 'react';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { parseFirestoreIssuanceError, useFirebase } from '../contexts/FirebaseContext';
import { ALL_LESSONS } from '../data/lessons';
import { db } from '../firebase';
import {
  ChapterProgress,
  FirestoreProgressRecord,
  SimulatorAttempt,
  SimulatorScenarioId,
  StudentProgressState,
} from '../types/curriculum';

const STORAGE_KEY = 'sudan_tech_akinci_lab_progress_v1';
export const REQUIRED_SCENARIOS: SimulatorScenarioId[] = [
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
    const parsed = JSON.parse(raw) as Partial<StudentProgressState> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      studentName: typeof parsed.studentName === 'string' ? parsed.studentName : '',
      developerAvatarDataUrl:
        typeof parsed.developerAvatarDataUrl === 'string' ? parsed.developerAvatarDataUrl : null,
      chapters:
        parsed.chapters && typeof parsed.chapters === 'object' && !Array.isArray(parsed.chapters)
          ? parsed.chapters
          : {},
      simulatorCompleted: Boolean(parsed.simulatorCompleted),
      simulatorScenarios:
        parsed.simulatorScenarios &&
        typeof parsed.simulatorScenarios === 'object' &&
        !Array.isArray(parsed.simulatorScenarios)
          ? parsed.simulatorScenarios
          : {},
      simulatorAttempts: Array.isArray(parsed.simulatorAttempts) ? parsed.simulatorAttempts : [],
      lastVisitedLessonId:
        typeof parsed.lastVisitedLessonId === 'number' && !Number.isNaN(parsed.lastVisitedLessonId)
          ? parsed.lastVisitedLessonId
          : 1,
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

function getChapterProgress(
  chapters: Record<number, ChapterProgress> | Record<string, ChapterProgress> | undefined,
  lessonId: number
): ChapterProgress | undefined {
  if (!chapters) return undefined;
  const record = chapters as Record<string, ChapterProgress | undefined>;
  return record[String(lessonId)] ?? record[lessonId as unknown as string];
}

export function computeProgressMetrics(
  state: Pick<StudentProgressState, 'chapters' | 'simulatorScenarios'> | FirestoreProgressRecord
) {
  let completedChapters = 0;
  let totalQuizPoints = 0;
  let submittedQuizzes = 0;
  let totalStepsDone = 0;
  let totalStepsAll = 0;

  ALL_LESSONS.forEach((lesson) => {
    totalStepsAll += lesson.steps.length;
    const cp = getChapterProgress(state.chapters, lesson.id);
    if (!cp) return;
    totalStepsDone += cp.completedStepIds?.length ?? 0;
    if (cp.quizSubmitted && cp.quizScore !== null && cp.quizScore !== undefined) {
      submittedQuizzes += 1;
      totalQuizPoints += cp.quizScore;
      if (cp.quizScore >= 60) {
        completedChapters += 1;
      }
    }
  });

  const scenarioScores = REQUIRED_SCENARIOS.map(
    (id) => state.simulatorScenarios?.[id] ?? 0
  );
  const passedScenariosCount = scenarioScores.filter((s) => s >= 80).length;
  const completedCount = scenarioScores.filter((s) => s > 0).length;
  const computedAvgScore =
    completedCount > 0
      ? Math.round(scenarioScores.reduce((a, b) => a + b, 0) / REQUIRED_SCENARIOS.length)
      : 0;

  const simulatorAvgScore =
    'simulatorAvgScore' in state && typeof state.simulatorAvgScore === 'number'
      ? Math.max(computedAvgScore, state.simulatorAvgScore)
      : computedAvgScore;

  const ch10 = getChapterProgress(state.chapters, 10);
  const finalExamScore = ch10?.quizSubmitted ? (ch10.quizScore ?? null) : null;
  const finalExamPassed = Boolean(ch10?.quizSubmitted && (ch10.quizScore ?? 0) >= 60);

  const avgQuizScore = submittedQuizzes > 0 ? Math.round(totalQuizPoints / submittedQuizzes) : 0;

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
    completedChapters,
    submittedQuizzes,
    avgQuizScore,
    totalStepsDone,
    totalStepsAll,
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
  remote: Partial<FirestoreProgressRecord> | null,
  hasLocalActivity: boolean
): StudentProgressState {
  if (!remote) return local;

  const mergedChapters: Record<number, ChapterProgress> = {};
  ALL_LESSONS.forEach((lesson) => {
    const localCp = getChapterProgress(local.chapters, lesson.id);
    const remoteCp = getChapterProgress(remote.chapters, lesson.id);

    if (!localCp && !remoteCp) return;
    if (!localCp && remoteCp) {
      mergedChapters[lesson.id] = {
        completedStepIds: [...(remoteCp.completedStepIds ?? [])],
        quizAnswers: { ...(remoteCp.quizAnswers ?? {}) },
        quizScore: remoteCp.quizScore ?? null,
        quizSubmitted: Boolean(remoteCp.quizSubmitted),
      };
      return;
    }
    if (localCp && !remoteCp) {
      mergedChapters[lesson.id] = localCp;
      return;
    }

    if (localCp && remoteCp) {
      const mergedSteps = Array.from(
        new Set([...(remoteCp.completedStepIds ?? []), ...(localCp.completedStepIds ?? [])])
      );
      const localSubmittedScore = localCp.quizSubmitted ? (localCp.quizScore ?? -1) : -1;
      const remoteSubmittedScore = remoteCp.quizSubmitted ? (remoteCp.quizScore ?? -1) : -1;
      const bestSubmittedScore = Math.max(localSubmittedScore, remoteSubmittedScore);
      const useLocalQuiz = localSubmittedScore > remoteSubmittedScore;

      mergedChapters[lesson.id] = {
        completedStepIds: mergedSteps,
        quizAnswers: useLocalQuiz
          ? { ...(remoteCp.quizAnswers ?? {}), ...(localCp.quizAnswers ?? {}) }
          : { ...(localCp.quizAnswers ?? {}), ...(remoteCp.quizAnswers ?? {}) },
        quizScore:
          bestSubmittedScore >= 0
            ? bestSubmittedScore
            : Math.max(localCp.quizScore ?? -1, remoteCp.quizScore ?? -1) >= 0
            ? Math.max(localCp.quizScore ?? -1, remoteCp.quizScore ?? -1)
            : null,
        quizSubmitted: Boolean(remoteCp.quizSubmitted || localCp.quizSubmitted),
      };
    }
  });

  const mergedScenarios: Partial<Record<SimulatorScenarioId, number>> = {};
  REQUIRED_SCENARIOS.forEach((id) => {
    const lVal = local.simulatorScenarios?.[id];
    const rVal = remote.simulatorScenarios?.[id];
    if (typeof lVal === 'number' || typeof rVal === 'number') {
      mergedScenarios[id] = Math.max(lVal ?? 0, rVal ?? 0);
    }
  });

  const seenAttempts = new Set<string>();
  const combinedAttempts: SimulatorAttempt[] = [];
  [...(local.simulatorAttempts ?? []), ...(remote.simulatorAttempts ?? [])]
    .filter((att): att is SimulatorAttempt => Boolean(att && typeof att === 'object' && att.id))
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .forEach((att) => {
      if (!seenAttempts.has(att.id)) {
        seenAttempts.add(att.id);
        combinedAttempts.push(att);
      }
    });

  const remoteLesson =
    typeof remote.lastVisitedLessonId === 'number' ? remote.lastVisitedLessonId : 1;
  const localLesson =
    typeof local.lastVisitedLessonId === 'number' ? local.lastVisitedLessonId : 1;

  const remoteTime = toMillis(remote.updatedAt);
  const localTime = toMillis(local.updatedAt);
  const resolvedLessonId =
    hasLocalActivity && (localTime >= remoteTime || remoteLesson === 1) && localLesson > 1
      ? localLesson
      : remoteLesson || localLesson || 1;

  return {
    studentName: remote.studentName || local.studentName || '',
    developerAvatarDataUrl: local.developerAvatarDataUrl ?? null,
    chapters: mergedChapters,
    simulatorCompleted: Boolean(local.simulatorCompleted || remote.simulatorCompleted),
    simulatorScenarios: mergedScenarios,
    simulatorAttempts: combinedAttempts.slice(0, 12),
    lastVisitedLessonId: Math.min(10, Math.max(1, resolvedLessonId)),
    updatedAt: new Date().toISOString(),
  };
}

function remoteDocToLocalState(
  remote: FirestoreProgressRecord,
  prevLocal: StudentProgressState
): StudentProgressState {
  const chapters: Record<number, ChapterProgress> = {};
  ALL_LESSONS.forEach((lesson) => {
    const cp = getChapterProgress(remote.chapters, lesson.id);
    if (cp) {
      chapters[lesson.id] = {
        completedStepIds: [...(cp.completedStepIds ?? [])],
        quizAnswers: { ...(cp.quizAnswers ?? {}) },
        quizScore: cp.quizScore ?? null,
        quizSubmitted: Boolean(cp.quizSubmitted),
      };
    }
  });
  return {
    studentName: remote.studentName || prevLocal.studentName || '',
    developerAvatarDataUrl: prevLocal.developerAvatarDataUrl ?? null,
    chapters,
    simulatorCompleted: Boolean(remote.simulatorCompleted),
    simulatorScenarios: { ...(remote.simulatorScenarios ?? {}) },
    simulatorAttempts: Array.isArray(remote.simulatorAttempts) ? remote.simulatorAttempts : [],
    lastVisitedLessonId: Math.min(10, Math.max(1, remote.lastVisitedLessonId || 1)),
    updatedAt: new Date().toISOString(),
  };
}

export type ProgressSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface ProgressSyncErrorInfo {
  code: string;
  arabicReason: string;
  rawMessage: string;
}

export function useProgress() {
  const [progress, setProgress] = useState<StudentProgressState>(loadInitialProgress);
  const [remoteProgress, setRemoteProgress] = useState<FirestoreProgressRecord | null>(null);
  const [remoteProgressLoading, setRemoteProgressLoading] = useState(false);
  const [progressSyncPending, setProgressSyncPending] = useState(false);
  const [progressSyncStatus, setProgressSyncStatus] = useState<ProgressSyncStatus>('idle');
  const [progressSyncError, setProgressSyncError] = useState<string | null>(null);
  const [progressSyncErrorInfo, setProgressSyncErrorInfo] = useState<ProgressSyncErrorInfo | null>(null);

  const { user, authReady, userProfile } = useFirebase();

  const syncedUidRef = useRef<string | null>(null);
  const wasSignedInRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>('');
  const progressRef = useRef<StudentProgressState>(progress);
  progressRef.current = progress;
  const profileFullNameRef = useRef<string>(userProfile?.fullName ?? '');
  profileFullNameRef.current = userProfile?.fullName ?? '';
  const migratedFromLocalRef = useRef<boolean>(false);
  migratedFromLocalRef.current = Boolean(remoteProgress?.migratedFromLocal);

  // Persist local cache for offline & guest browsing
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Storage quota fallback silently ignored
    }
  }, [progress]);

  // Build blueprint-compliant Firestore progress payload matching isValidProgress in firestore.rules literally
  const buildRemotePayload = useCallback(
    (uid: string, state: StudentProgressState, migratedFromLocal: boolean) => {
      const metrics = computeProgressMetrics(state);
      const compactChapters: Record<string, ChapterProgress> = {};
      ALL_LESSONS.forEach((lesson) => {
        const v = getChapterProgress(state.chapters, lesson.id);
        if (!v) return;
        const cleanAnswers: Record<string, number> = {};
        if (v.quizAnswers && typeof v.quizAnswers === 'object') {
          Object.entries(v.quizAnswers).forEach(([qId, ansIdx]) => {
            if (typeof ansIdx === 'number' && Number.isFinite(ansIdx)) {
              cleanAnswers[qId] = ansIdx;
            }
          });
        }
        compactChapters[String(lesson.id)] = {
          completedStepIds: (Array.isArray(v.completedStepIds) ? v.completedStepIds : [])
            .filter((s): s is string => typeof s === 'string')
            .slice(0, 30),
          quizAnswers: cleanAnswers,
          quizScore:
            typeof v.quizScore === 'number' && Number.isFinite(v.quizScore)
              ? Math.max(0, Math.min(100, Math.round(v.quizScore)))
              : null,
          quizSubmitted: Boolean(v.quizSubmitted),
        };
      });

      const compactScenarios: Partial<Record<SimulatorScenarioId, number>> = {};
      REQUIRED_SCENARIOS.forEach((id) => {
        const val = state.simulatorScenarios?.[id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          compactScenarios[id] = Math.max(0, Math.min(100, Math.round(val)));
        }
      });

      const cleanAttempts: SimulatorAttempt[] = (
        Array.isArray(state.simulatorAttempts) ? state.simulatorAttempts : []
      )
        .filter((a): a is SimulatorAttempt => Boolean(a && typeof a === 'object' && !Array.isArray(a)))
        .slice(0, 12)
        .map((a) => ({
          id: String(a.id ?? ''),
          scenarioId: a.scenarioId,
          scenarioTitle: String(a.scenarioTitle ?? a.scenarioId ?? ''),
          score: Math.max(0, Math.min(100, Math.round(Number(a.score) || 0))),
          stars: a.stars === 3 ? 3 : a.stars === 2 ? 2 : 1,
          passed: Boolean(a.passed),
          timestamp: String(a.timestamp ?? new Date().toISOString()),
        }));

      return {
        uid,
        studentName: (profileFullNameRef.current || state.studentName || '').trim().slice(0, 100),
        chapters: compactChapters,
        simulatorCompleted: Boolean(state.simulatorCompleted),
        simulatorScenarios: compactScenarios,
        simulatorAttempts: cleanAttempts,
        overallPct: Math.max(0, Math.min(100, Math.round(metrics.overallPct))),
        simulatorAvgScore: Math.max(0, Math.min(100, Math.round(metrics.simulatorAvgScore))),
        passedScenariosCount: Math.max(0, Math.min(5, Math.round(metrics.passedScenariosCount))),
        lastVisitedLessonId: Math.min(10, Math.max(1, Math.round(Number(state.lastVisitedLessonId) || 1))),
        migratedFromLocal: Boolean(migratedFromLocal),
      };
    },
    []
  );

  // Explicit immediate sync + read-back from Firestore progress/{uid}
  const syncProgressNow = useCallback(
    async (overrideState?: StudentProgressState): Promise<FirestoreProgressRecord | null> => {
      if (!user) return null;
      const uid = user.uid;
      const stateToSave = overrideState ?? progressRef.current;
      const payload = buildRemotePayload(uid, stateToSave, migratedFromLocalRef.current);
      const docRef = doc(db, 'progress', uid);

      setProgressSyncPending(true);
      setProgressSyncStatus('syncing');
      setProgressSyncError(null);
      setProgressSyncErrorInfo(null);
      try {
        await setDoc(docRef, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        lastSavedSignatureRef.current = JSON.stringify(payload);

        const freshSnap = await getDoc(docRef);
        if (freshSnap.exists()) {
          const confirmed = freshSnap.data() as FirestoreProgressRecord;
          setRemoteProgress(confirmed);
          setProgressSyncStatus('synced');
          setProgressSyncPending(false);
          return confirmed;
        }
        setProgressSyncStatus('synced');
        setProgressSyncPending(false);
        return null;
      } catch (err) {
        const parsed = parseFirestoreIssuanceError(err);
        console.error('Progress sync failed:', parsed, err);
        setProgressSyncError(`${parsed.code}: ${parsed.arabicReason}`);
        setProgressSyncErrorInfo(parsed);
        setProgressSyncStatus('error');
        setProgressSyncPending(false);
        return null;
      }
    },
    [user, buildRemotePayload]
  );

  // One-time load & local-data migration on sign-in, plus live server snapshot & clean sign-out reset
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      syncedUidRef.current = null;
      lastSavedSignatureRef.current = '';
      setRemoteProgress(null);
      setRemoteProgressLoading(false);
      setProgressSyncPending(false);
      setProgressSyncStatus('idle');
      setProgressSyncError(null);
      setProgressSyncErrorInfo(null);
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
    const uid = user.uid;
    let cancelled = false;
    const progressDocRef = doc(db, 'progress', uid);

    const unsubscribe = onSnapshot(
      progressDocRef,
      { includeMetadataChanges: true },
      (snap) => {
        if (cancelled) return;
        if (snap.exists() && !snap.metadata.hasPendingWrites) {
          setRemoteProgress(snap.data() as FirestoreProgressRecord);
          setProgressSyncError(null);
          setProgressSyncErrorInfo(null);
          setProgressSyncStatus('synced');
        } else if (!snap.exists() && !snap.metadata.fromCache) {
          setRemoteProgress(null);
        }
      },
      (err) => {
        if (cancelled) return;
        const parsed = parseFirestoreIssuanceError(err);
        console.error('Progress snapshot error:', parsed, err);
        setProgressSyncError(`${parsed.code}: ${parsed.arabicReason}`);
        setProgressSyncErrorInfo(parsed);
        setProgressSyncStatus('error');
      }
    );

    if (syncedUidRef.current !== uid) {
      const syncInitial = async () => {
        setRemoteProgressLoading(true);
        setProgressSyncStatus('syncing');
        setProgressSyncError(null);
        setProgressSyncErrorInfo(null);
        try {
          const snap = await getDoc(progressDocRef);
          if (cancelled) return;

          const remoteData = snap.exists()
            ? (snap.data() as FirestoreProgressRecord)
            : null;
          const localSnapshot = loadInitialProgress();
          const hasLocalWork =
            Object.values(localSnapshot.chapters).some(
              (cp) => (cp?.completedStepIds?.length ?? 0) > 0 || Boolean(cp?.quizSubmitted)
            ) ||
            Object.values(localSnapshot.simulatorScenarios).some((s) => (s ?? 0) > 0) ||
            localSnapshot.simulatorAttempts.length > 0;
          const hasLocalActivity = hasLocalWork || localSnapshot.lastVisitedLessonId > 1;

          const merged = mergeProgressStates(localSnapshot, remoteData, hasLocalActivity);
          if (!merged.studentName && profileFullNameRef.current) {
            merged.studentName = profileFullNameRef.current;
          }

          setProgress(merged);

          const payload = buildRemotePayload(
            uid,
            merged,
            Boolean(remoteData?.migratedFromLocal || hasLocalWork)
          );

          if (!snap.exists() || hasLocalActivity) {
            await setDoc(progressDocRef, {
              ...payload,
              updatedAt: serverTimestamp(),
            });
            lastSavedSignatureRef.current = JSON.stringify(payload);
            const confirmedSnap = await getDoc(progressDocRef);
            if (!cancelled && confirmedSnap.exists()) {
              setRemoteProgress(confirmedSnap.data() as FirestoreProgressRecord);
            }
          } else if (remoteData) {
            lastSavedSignatureRef.current = JSON.stringify(payload);
            setRemoteProgress(remoteData);
          }

          if (!cancelled) {
            syncedUidRef.current = uid;
            setProgressSyncStatus('synced');
          }
        } catch (err) {
          if (!cancelled) {
            const parsed = parseFirestoreIssuanceError(err);
            console.error('Initial progress migration error:', parsed, err);
            setProgressSyncError(`${parsed.code}: ${parsed.arabicReason}`);
            setProgressSyncErrorInfo(parsed);
            setProgressSyncStatus('error');
          }
        } finally {
          if (!cancelled) {
            setRemoteProgressLoading(false);
          }
        }
      };

      void syncInitial();
    } else {
      setRemoteProgressLoading(false);
    }

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, user, buildRemotePayload]);

  // Fast sync to Firestore whenever signed-in progress changes
  useEffect(() => {
    if (!authReady || !user || syncedUidRef.current !== user.uid) return;

    const uid = user.uid;
    const payload = buildRemotePayload(uid, progress, migratedFromLocalRef.current);
    const sig = JSON.stringify(payload);
    if (sig === lastSavedSignatureRef.current) {
      setProgressSyncPending(false);
      return;
    }

    setProgressSyncPending(true);
    setProgressSyncStatus('syncing');
    const timer = window.setTimeout(async () => {
      try {
        await setDoc(doc(db, 'progress', uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        lastSavedSignatureRef.current = sig;
        const confirmed = await getDoc(doc(db, 'progress', uid));
        if (confirmed.exists()) {
          setRemoteProgress(confirmed.data() as FirestoreProgressRecord);
        }
        setProgressSyncError(null);
        setProgressSyncErrorInfo(null);
        setProgressSyncStatus('synced');
      } catch (err) {
        const parsed = parseFirestoreIssuanceError(err);
        console.error('Progress sync warning:', parsed, err);
        setProgressSyncError(`${parsed.code}: ${parsed.arabicReason}`);
        setProgressSyncErrorInfo(parsed);
        setProgressSyncStatus('error');
      } finally {
        setProgressSyncPending(false);
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [authReady, user, progress, buildRemotePayload]);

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
      const rounded = Math.max(0, Math.min(100, Math.round(scorePercent)));
      const bestScore =
        existing.quizSubmitted && typeof existing.quizScore === 'number'
          ? Math.max(existing.quizScore, rounded)
          : rounded;
      return {
        ...prev,
        chapters: {
          ...prev.chapters,
          [lessonId]: {
            ...existing,
            quizScore: bestScore,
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
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    if (user && remoteProgress) {
      setProgress((prev) => remoteDocToLocalState(remoteProgress, prev));
      return;
    }
    setProgress({
      ...DEFAULT_STATE,
      updatedAt: new Date().toISOString(),
    });
  }, [user, remoteProgress]);

  return {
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
  };
}
