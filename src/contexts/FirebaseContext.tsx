import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { ADMIN_EMAIL, CERT_ID_REGEX, generateCertIdForUid } from '../config/admin';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  CertificateRecord,
  FirestoreProgressRecord,
  UserProfileRecord,
} from '../types/curriculum';

export class CertificateIssuanceError extends Error {
  code: string;
  arabicReason: string;
  rawMessage: string;

  constructor(code: string, arabicReason: string, rawMessage = '') {
    super(`${code}: ${arabicReason}`);
    this.name = 'CertificateIssuanceError';
    this.code = code;
    this.arabicReason = arabicReason;
    this.rawMessage = rawMessage;
  }
}

export function parseFirestoreIssuanceError(err: unknown): {
  code: string;
  arabicReason: string;
  rawMessage: string;
} {
  if (err instanceof CertificateIssuanceError) {
    return {
      code: err.code,
      arabicReason: err.arabicReason,
      rawMessage: err.rawMessage,
    };
  }

  const rawCode = (err as { code?: string })?.code;
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const codeMatch = rawMessage.match(
    /(permission-denied|unauthenticated|failed-precondition|already-exists|not-found|unavailable|aborted|invalid-argument|deadline-exceeded)/i
  );
  const code = (rawCode || codeMatch?.[1] || 'unknown').toLowerCase();

  switch (code) {
    case 'permission-denied':
      return {
        code,
        rawMessage,
        arabicReason:
          'رفضت قواعد أمان Firestore عملية الإصدار: تأكد من حفظ progress/{uid} في قاعدة البيانات (passedScenariosCount == 5 و simulatorAvgScore >= 80)، واكتمال بيانات users/{uid}، وخلو certificateId السابق، وتوافق القواعد المنشورة في المشروع.',
      };
    case 'unauthenticated':
      return {
        code,
        rawMessage,
        arabicReason: 'انتهت جلسة تسجيل الدخول أو لم يتم التحقق من الهوية؛ أعد تسجيل الدخول ثم حاول مجدداً.',
      };
    case 'failed-precondition':
      return {
        code,
        rawMessage,
        arabicReason:
          'تعذر إتمام المعاملة لأن حالة الحساب أو الشهادة تغيّرت أثناء التنفيذ أو غير مستوفية للشرط المسبق.',
      };
    case 'already-exists':
      return {
        code,
        rawMessage,
        arabicReason: 'رقم الشهادة محجوز مسبقاً في قاعدة البيانات ولا يمكن تعديله أو استبداله.',
      };
    case 'not-found':
      return {
        code,
        rawMessage,
        arabicReason: 'مستند المستخدم (users) أو التقدم (progress) غير موجود في Firestore.',
      };
    case 'unavailable':
    case 'deadline-exceeded':
      return {
        code,
        rawMessage,
        arabicReason: 'تعذر الاتصال بخادم Firestore حالياً؛ تحقق من اتصال الإنترنت وأعد المحاولة.',
      };
    case 'aborted':
      return {
        code,
        rawMessage,
        arabicReason: 'تم إلغاء المعاملة بسبب تعديل متزامن؛ اضغط على زر الإصدار مرة أخرى.',
      };
    case 'invalid-argument':
      return {
        code,
        rawMessage,
        arabicReason: 'إحدى القيم المرسلة لا تطابق الصيغة المطلوبة في Firestore.',
      };
    default:
      return {
        code,
        rawMessage,
        arabicReason: rawMessage || 'حدث خطأ غير متوقع أثناء إصدار الشهادة في Firestore.',
      };
  }
}

function generateRandomCertId(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SYEA-2026-${suffix}`;
}

function formatArabicIssuedDateLabel(): string {
  const formatted = new Date()
    .toLocaleDateString('ar-SD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
    .trim();
  if (formatted.length >= 4 && formatted.length <= 40) {
    return formatted;
  }
  if (formatted.length > 40) {
    return formatted.slice(0, 40).trim();
  }
  return new Date().toISOString().slice(0, 10);
}

export interface ProfileFormInput {
  fullName: string;
  state: string;
  organization: string;
  contact: string;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfileRecord | null;
  profileLoading: boolean;
  needsProfileSetup: boolean;
  certificateRecord: CertificateRecord | null;
  certificateLoading: boolean;
  certificateError: string | null;
  isAdminUser: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (
    email: string,
    password: string,
    profile: ProfileFormInput
  ) => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  saveUserProfile: (
    input: ProfileFormInput,
    initialOverallScore?: number
  ) => Promise<UserProfileRecord>;
  issueCertificateAtomic: () => Promise<CertificateRecord>;
  refreshProfile: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function sanitizeProfileInput(input: ProfileFormInput) {
  return {
    fullName: input.fullName.trim().slice(0, 100),
    state: input.state.trim().slice(0, 60),
    organization: input.organization.trim().slice(0, 100),
    contact: input.contact.trim().slice(0, 120),
  };
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [certificateRecord, setCertificateRecord] = useState<CertificateRecord | null>(null);
  const [certificateLoading, setCertificateLoading] = useState(false);
  const [certificateError, setCertificateError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [profileSetupDismissed, setProfileSetupDismissed] = useState(false);

  const loadUserData = useCallback(async (uid: string) => {
    setProfileLoading(true);
    setCertificateError(null);
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);
    try {
      const snap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
      if (!snap.exists()) {
        setUserProfile(null);
        setCertificateRecord(null);
        return;
      }
      const profile = snap.data() as UserProfileRecord;
      setUserProfile(profile);

      if (profile.certificateId) {
        setCertificateLoading(true);
        const certRef = doc(db, 'certificates', profile.certificateId);
        try {
          const certSnap = await getDocFromServer(certRef).catch(() => getDoc(certRef));
          if (certSnap.exists()) {
            const raw = certSnap.data() as Record<string, unknown>;
            setCertificateRecord({
              certId: String(raw.certId ?? profile.certificateId),
              studentName: String(raw.studentName ?? profile.fullName),
              scorePct: Number(raw.scorePct ?? 0),
              issuedDateLabel: String(raw.issuedDateLabel ?? ''),
              status: 'valid',
              issuedAt: raw.issuedAt,
            });
          } else {
            setCertificateRecord(null);
            setCertificateError(`لم يُعثر على سجل الشهادة (${profile.certificateId}) في Firestore.`);
          }
        } catch (certErr) {
          console.error('Failed to load issued certificate:', certErr);
          const parsed = parseFirestoreIssuanceError(certErr);
          setCertificateRecord(null);
          setCertificateError(`${parsed.code}: ${parsed.arabicReason}`);
        } finally {
          setCertificateLoading(false);
        }
      } else {
        setCertificateRecord(null);
      }
    } catch (err) {
      console.error('Failed to load user profile:', userPath, err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadUserData(firebaseUser.uid);
      } else {
        setUserProfile(null);
        setCertificateRecord(null);
        setCertificateLoading(false);
        setCertificateError(null);
      }
    });
    return unsub;
  }, [loadUserData]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    if (cred.user) {
      const snap = await getDoc(doc(db, 'users', cred.user.uid)).catch(() => null);
      if (snap?.exists()) {
        setAuthModalOpen(false);
      }
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user) {
      const snap = await getDoc(doc(db, 'users', cred.user.uid)).catch(() => null);
      if (snap?.exists()) {
        setAuthModalOpen(false);
      }
    }
  }, []);

  const registerWithEmail = useCallback(
    async (email: string, password: string, profileInput: ProfileFormInput) => {
      const clean = sanitizeProfileInput(profileInput);
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const u = cred.user;
      if (clean.fullName) {
        await updateProfile(u, { displayName: clean.fullName }).catch(() => {});
      }
      sendEmailVerification(u).catch(() => {});

      const userPath = `users/${u.uid}`;
      const record: UserProfileRecord = {
        uid: u.uid,
        fullName: clean.fullName,
        state: clean.state,
        organization: clean.organization,
        contact: clean.contact || email.trim().slice(0, 120),
        email: (u.email || email.trim()).slice(0, 120),
        certificateId: '',
        overallScore: 0,
        passedCertificate: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'users', u.uid), record);
        setUserProfile(record);
        setAuthModalOpen(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userPath);
      }
    },
    []
  );

  const sendResetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const saveUserProfile = useCallback(
    async (input: ProfileFormInput, initialOverallScore = 0): Promise<UserProfileRecord> => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('يجب تسجيل الدخول أولاً.');
      }
      const clean = sanitizeProfileInput(input);
      const uid = currentUser.uid;
      const userPath = `users/${uid}`;
      const ref = doc(db, 'users', uid);

      try {
        const existingSnap = await getDoc(ref);
        if (!existingSnap.exists()) {
          const safeOverall = Math.max(0, Math.min(100, Math.round(initialOverallScore)));
          const newProfile: UserProfileRecord = {
            uid,
            fullName: clean.fullName,
            state: clean.state,
            organization: clean.organization,
            contact: clean.contact || (currentUser.email ?? 'غير محدد').slice(0, 120),
            email: (currentUser.email ?? '').slice(0, 120),
            certificateId: '',
            overallScore: safeOverall,
            passedCertificate: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, newProfile);
          setUserProfile(newProfile);
          return newProfile;
        } else {
          const prev = existingSnap.data() as UserProfileRecord;
          await updateDoc(ref, {
            fullName: clean.fullName,
            state: clean.state,
            organization: clean.organization,
            contact: clean.contact,
            email: (currentUser.email ?? prev.email ?? '').slice(0, 120),
            updatedAt: serverTimestamp(),
          });
          const updated: UserProfileRecord = {
            ...prev,
            fullName: clean.fullName,
            state: clean.state,
            organization: clean.organization,
            contact: clean.contact,
          };
          setUserProfile(updated);
          return updated;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      }
    },
    []
  );

  // Direct Spark-plan atomic certificate issuance via runTransaction (certificates/{certId} + users/{uid})
  // Reads progress/{uid} & users/{uid} inside the transaction, verifies every firestore.rules condition literally,
  // commits atomically, then reloads the persisted certificate record directly from Firestore.
  const issueCertificateAtomic = useCallback(async (): Promise<CertificateRecord> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new CertificateIssuanceError(
        'unauthenticated',
        'يجب تسجيل الدخول أولاً قبل إصدار الشهادة.'
      );
    }

    const uid = currentUser.uid;
    const userRef = doc(db, 'users', uid);
    const progressRef = doc(db, 'progress', uid);
    const primaryCertId = generateCertIdForUid(uid);

    try {
      const issuedCertId = await runTransaction(db, async (transaction) => {
        const userSnap = await transaction.get(userRef);
        const progressSnap = await transaction.get(progressRef);

        if (!userSnap.exists()) {
          throw new CertificateIssuanceError(
            'not-found',
            'ملف التسجيل (users) غير موجود في Firestore. أكمل بيانات التسجيل أولاً.'
          );
        }

        const profile = userSnap.data() as UserProfileRecord;

        // If already issued in users/{uid}, return existing certificateId so caller loads it from Firestore
        if (profile.certificateId) {
          return profile.certificateId;
        }

        if (profile.passedCertificate !== false) {
          throw new CertificateIssuanceError(
            'failed-precondition',
            'حقل passedCertificate في ملفك ليس false بينما certificateId فارغ؛ تعذر الربط التلقائي.'
          );
        }

        if (!progressSnap.exists()) {
          throw new CertificateIssuanceError(
            'not-found',
            'مستند التقدم progress/{uid} غير موجود في Firestore بعد. قم بمزامنة التقدم أولاً.'
          );
        }

        const remoteProg = progressSnap.data() as FirestoreProgressRecord;
        const passedScenariosCount = Number(remoteProg.passedScenariosCount ?? 0);
        const simulatorAvgScore = Number(remoteProg.simulatorAvgScore ?? 0);
        const ch10 = remoteProg.chapters?.['10'];
        const finalExamPassed = Boolean(ch10?.quizSubmitted && Number(ch10.quizScore ?? 0) >= 60);

        if (passedScenariosCount !== 5) {
          throw new CertificateIssuanceError(
            'failed-precondition',
            `عدد السيناريوهات المجتازة في progress/${uid} هو ${passedScenariosCount} من 5 (المطلوب 5/5 بنسبة 80% فأكثر).`
          );
        }

        if (simulatorAvgScore < 80) {
          throw new CertificateIssuanceError(
            'failed-precondition',
            `متوسط المحاكاة في progress/${uid} هو ${simulatorAvgScore}% (المطلوب 80% فأكثر).`
          );
        }

        if (!finalExamPassed) {
          throw new CertificateIssuanceError(
            'failed-precondition',
            'اختبار الفصل الأخير (الفصل 10) في progress/{uid} غير مجتاز بنسبة 60% فأكثر بعد.'
          );
        }

        const cleanName = String(profile.fullName ?? '').trim().slice(0, 100);
        if (cleanName.length < 2) {
          throw new CertificateIssuanceError(
            'invalid-argument',
            'الاسم الكامل في بيانات التسجيل أقل من حرفين؛ عدّل ملفك الشخصي أولاً.'
          );
        }

        const safeScorePct = Math.min(100, Math.round(simulatorAvgScore));
        if (safeScorePct < 80) {
          throw new CertificateIssuanceError(
            'failed-precondition',
            `نسبة الشهادة المحسوبة (${safeScorePct}%) أقل من الحد الأدنى المطلوب في قواعد Firestore (80%).`
          );
        }

        const safeOverall = Math.max(0, Math.min(100, Math.round(Number(remoteProg.overallPct ?? 0))));

        let candidateCertId = primaryCertId;
        let certRef = doc(db, 'certificates', candidateCertId);
        const primaryCertSnap = await transaction.get(certRef);
        if (primaryCertSnap.exists()) {
          candidateCertId = generateRandomCertId();
          certRef = doc(db, 'certificates', candidateCertId);
          const fallbackSnap = await transaction.get(certRef);
          if (fallbackSnap.exists()) {
            throw new CertificateIssuanceError(
              'already-exists',
              'تعذر توليد رقم شهادة غير مستخدم؛ أعد المحاولة الآن.'
            );
          }
        }

        if (!CERT_ID_REGEX.test(candidateCertId)) {
          throw new CertificateIssuanceError(
            'invalid-argument',
            'صيغة رقم الشهادة المولد لا تطابق SYEA-2026-XXXXXX.'
          );
        }

        const issuedDateLabel = formatArabicIssuedDateLabel();

        transaction.set(certRef, {
          certId: candidateCertId,
          studentName: cleanName,
          scorePct: safeScorePct,
          issuedDateLabel,
          status: 'valid',
          issuedAt: serverTimestamp(),
        });

        transaction.update(userRef, {
          certificateId: candidateCertId,
          overallScore: safeOverall,
          passedCertificate: true,
          updatedAt: serverTimestamp(),
        });

        return candidateCertId;
      });

      // Strictly reload persisted certificate & user profile from Firestore server (no local fabrication)
      const persistedCertRef = doc(db, 'certificates', issuedCertId);
      const persistedCertSnap = await getDocFromServer(persistedCertRef).catch(() =>
        getDoc(persistedCertRef)
      );
      if (!persistedCertSnap.exists()) {
        throw new CertificateIssuanceError(
          'not-found',
          `تمت المعاملة لكن تعذر قراءة الشهادة (${issuedCertId}) من Firestore بعد الحفظ.`
        );
      }

      const raw = persistedCertSnap.data() as Record<string, unknown>;
      const loadedCert: CertificateRecord = {
        certId: String(raw.certId ?? issuedCertId),
        studentName: String(raw.studentName ?? ''),
        scorePct: Number(raw.scorePct ?? 0),
        issuedDateLabel: String(raw.issuedDateLabel ?? ''),
        status: 'valid',
        issuedAt: raw.issuedAt,
      };
      setCertificateRecord(loadedCert);
      setCertificateError(null);

      // Refresh users/{uid} from Firestore server as well
      const updatedUserSnap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
      if (updatedUserSnap.exists()) {
        setUserProfile(updatedUserSnap.data() as UserProfileRecord);
      }

      return loadedCert;
    } catch (err) {
      const parsed = parseFirestoreIssuanceError(err);
      console.error('Certificate issuance failed:', {
        code: parsed.code,
        arabicReason: parsed.arabicReason,
        rawMessage: parsed.rawMessage,
        err,
      });
      throw new CertificateIssuanceError(parsed.code, parsed.arabicReason, parsed.rawMessage);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setUserProfile(null);
    setCertificateRecord(null);
    setCertificateLoading(false);
    setCertificateError(null);
    setProfileSetupDismissed(false);
  }, []);

  const needsProfileSetup = Boolean(
    user && authReady && !profileLoading && !userProfile && !profileSetupDismissed
  );
  const isAdminUser = Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        userProfile,
        profileLoading,
        needsProfileSetup,
        certificateRecord,
        certificateLoading,
        certificateError,
        isAdminUser,
        authModalOpen,
        authModalMode,
        openAuthModal: (mode = 'login') => {
          setAuthModalMode(mode);
          setProfileSetupDismissed(false);
          setAuthModalOpen(true);
        },
        closeAuthModal: () => {
          setAuthModalOpen(false);
          setProfileSetupDismissed(true);
        },
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendResetPassword,
        resendVerificationEmail,
        saveUserProfile,
        issueCertificateAtomic,
        refreshProfile: async () => {
          if (auth.currentUser) await loadUserData(auth.currentUser.uid);
        },
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
