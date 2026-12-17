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
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_EMAIL, generateCertIdForUid } from '../config/admin';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { CertificateRecord, UserProfileRecord } from '../types/curriculum';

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
  issueCertificateAtomic: (params: {
    studentName: string;
    scorePct: number;
    overallScore: number;
  }) => Promise<CertificateRecord | null>;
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
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [profileSetupDismissed, setProfileSetupDismissed] = useState(false);

  const loadUserData = useCallback(async (uid: string) => {
    setProfileLoading(true);
    const userPath = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) {
        setUserProfile(null);
        setCertificateRecord(null);
        return;
      }
      const profile = snap.data() as UserProfileRecord;
      setUserProfile(profile);

      if (profile.certificateId) {
        try {
          const certSnap = await getDoc(doc(db, 'certificates', profile.certificateId));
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
          }
        } catch (certErr) {
          console.error('Failed to load issued certificate:', certErr);
          setCertificateRecord(null);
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

  // Direct Spark-plan atomic certificate issuance (certificates/{certId} + users/{uid})
  const issueCertificateAtomic = useCallback(
    async (params: {
      studentName: string;
      scorePct: number;
      overallScore: number;
    }): Promise<CertificateRecord | null> => {
      const currentUser = auth.currentUser;
      if (!currentUser) return null;

      const safeScore = Math.max(0, Math.min(100, Math.round(params.scorePct)));
      const safeOverall = Math.max(0, Math.min(100, Math.round(params.overallScore)));
      if (safeScore < 80) return null;

      const uid = currentUser.uid;
      const userRef = doc(db, 'users', uid);

      try {
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) return null;

        const profile = userSnap.data() as UserProfileRecord;
        if (profile.certificateId) {
          const existingCertSnap = await getDoc(doc(db, 'certificates', profile.certificateId));
          if (existingCertSnap.exists()) {
            const raw = existingCertSnap.data() as Record<string, unknown>;
            const existingCert: CertificateRecord = {
              certId: String(raw.certId ?? profile.certificateId),
              studentName: String(raw.studentName ?? profile.fullName),
              scorePct: Number(raw.scorePct ?? safeScore),
              issuedDateLabel: String(raw.issuedDateLabel ?? ''),
              status: 'valid',
              issuedAt: raw.issuedAt,
            };
            setCertificateRecord(existingCert);
            return existingCert;
          }
        }

        const certId = generateCertIdForUid(uid);
        const certRef = doc(db, 'certificates', certId);
        const existingByDeterministicId = await getDoc(certRef);

        if (existingByDeterministicId.exists()) {
          const raw = existingByDeterministicId.data() as Record<string, unknown>;
          const existingCert: CertificateRecord = {
            certId: String(raw.certId ?? certId),
            studentName: String(raw.studentName ?? profile.fullName),
            scorePct: Number(raw.scorePct ?? safeScore),
            issuedDateLabel: String(raw.issuedDateLabel ?? ''),
            status: 'valid',
            issuedAt: raw.issuedAt,
          };
          setCertificateRecord(existingCert);
          return existingCert;
        }

        const cleanName = (params.studentName || profile.fullName || 'متدرب المنصة')
          .trim()
          .slice(0, 100);
        const issuedDateLabel = new Date()
          .toLocaleDateString('ar-SD', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })
          .slice(0, 40);

        const newCertPayload: CertificateRecord = {
          certId,
          studentName: cleanName,
          scorePct: safeScore,
          issuedDateLabel,
          status: 'valid',
          issuedAt: serverTimestamp(),
        };

        const batch = writeBatch(db);
        batch.set(certRef, newCertPayload);
        batch.update(userRef, {
          certificateId: certId,
          overallScore: safeOverall,
          passedCertificate: true,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        const resolvedCert: CertificateRecord = {
          ...newCertPayload,
          issuedAt: new Date().toISOString(),
        };
        setCertificateRecord(resolvedCert);
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                certificateId: certId,
                overallScore: safeOverall,
                passedCertificate: true,
              }
            : prev
        );
        return resolvedCert;
      } catch (err) {
        console.error('Certificate issuance failed:', err);
        return null;
      }
    },
    []
  );

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setUserProfile(null);
    setCertificateRecord(null);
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
