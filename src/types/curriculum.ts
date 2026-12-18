export type AircraftPartId =
  | 'fuselage'
  | 'wings'
  | 'engines'
  | 'tail'
  | 'satcom'
  | 'sensors'
  | 'surfaces'
  | 'gear';

export type LabMode = 'explore' | 'airflow' | 'propulsion';

export type CameraPresetId = 'perspective' | 'front' | 'side' | 'top' | 'tail' | 'engines';

export interface AircraftPartInfo {
  id: AircraftPartId;
  nameAr: string;
  nameEn: string;
  category: string;
  confirmedFact: string;
  scientificPrinciple: string;
  keyFunctions: string[];
  focusPosition: [number, number, number];
  focusTarget: [number, number, number];
  explodeOffset: [number, number, number];
}

export interface LessonStep {
  id: string;
  title: string;
  summary: string;
  highlightPart?: AircraftPartId;
  labMode?: LabMode;
}

export interface GlossaryTerm {
  termAr: string;
  termEn: string;
  definition: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonSection {
  heading: string;
  body: string;
  factType: 'confirmed' | 'general';
}

export interface Lesson {
  id: number;
  slug: string;
  chapterLabel: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  focusPart?: AircraftPartId;
  labMode: LabMode;
  cameraPreset: CameraPresetId;
  sections: LessonSection[];
  steps: LessonStep[];
  glossary: GlossaryTerm[];
  quiz: QuizQuestion[];
}

export interface ChapterProgress {
  completedStepIds: string[];
  quizAnswers: Record<string, number>;
  quizScore: number | null;
  quizSubmitted: boolean;
}

export type SimulatorScenarioId = 'takeoff' | 'cruise' | 'turn' | 'fault_rtl' | 'landing';

export interface SimulatorAttempt {
  id: string;
  scenarioId: SimulatorScenarioId;
  scenarioTitle: string;
  score: number;
  stars: 1 | 2 | 3;
  passed: boolean;
  timestamp: string;
}

export interface StudentProgressState {
  studentName: string;
  developerAvatarDataUrl: string | null;
  chapters: Record<number, ChapterProgress>;
  simulatorCompleted: boolean;
  simulatorScenarios: Partial<Record<SimulatorScenarioId, number>>;
  simulatorAttempts: SimulatorAttempt[];
  lastVisitedLessonId: number;
  updatedAt: string;
}

export interface UserProfileRecord {
  uid: string;
  fullName: string;
  state: string;
  organization: string;
  contact: string;
  email: string;
  certificateId: string;
  overallScore: number;
  passedCertificate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CertificateRecord {
  certId: string;
  studentName: string;
  scorePct: number;
  issuedDateLabel: string;
  status: 'valid';
  issuedAt?: unknown;
}

export interface FirestoreProgressRecord {
  uid: string;
  studentName: string;
  chapters: Record<string, ChapterProgress>;
  simulatorCompleted: boolean;
  simulatorScenarios: Partial<Record<SimulatorScenarioId, number>>;
  simulatorAttempts: SimulatorAttempt[];
  overallPct: number;
  simulatorAvgScore: number;
  passedScenariosCount: number;
  lastVisitedLessonId: number;
  migratedFromLocal: boolean;
  updatedAt?: unknown;
}

