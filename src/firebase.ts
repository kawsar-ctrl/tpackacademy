import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AccessControlConfig,
  AdminRoleRecord,
  AssignmentReviewStatus,
  CertificationPathwayProgress,
  CustomCourseRecord,
  InstitutionSeatPlan,
  LearnerProgress,
  ModuleLayoutConfig,
  PaymentMethodType,
  PaymentRequestRecord,
  PracticalAssignmentSubmission,
  UploadedMaterialItem,
  UserAccessRecord,
  UserPlanTier,
  VerifiedCertificateRecord,
  VideoCheckpointMap
} from './types/lms';
import { sanitizeSafeMediaUrl } from './utils/accessHelpers';
import {
  getAcademyLabel,
  normalizeCourseCategory
} from './data/academiesData';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampStringList(items: string[], maxItems: number): string[] {
  return Array.from(new Set(items.filter((i) => typeof i === 'string'))).slice(
    0,
    maxItems
  );
}

function clampRecord<T>(
  record: Record<string, T> | undefined,
  maxEntries: number
): Record<string, T> {
  if (!record || typeof record !== 'object') return {};
  const entries = Object.entries(record).slice(0, maxEntries);
  return Object.fromEntries(entries);
}

function sanitizePathwayProgressForCloud(
  raw?: CertificationPathwayProgress
): CertificationPathwayProgress {
  const preAssessments: CertificationPathwayProgress['preAssessments'] = {};
  const interactiveResults: CertificationPathwayProgress['interactiveResults'] = {};
  const assignments: CertificationPathwayProgress['assignments'] = {};

  if (raw?.preAssessments && typeof raw.preAssessments === 'object') {
    Object.entries(raw.preAssessments)
      .slice(0, 60)
      .forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          preAssessments[k] = {
            courseId: clampString(v.courseId || k, 120),
            score: Number(v.score) || 0,
            total: Number(v.total) || 5,
            percentage: Number(v.percentage) || 0,
            readinessLabel: clampString(v.readinessLabel || '', 160),
            completedAt: clampString(v.completedAt || '', 60)
          };
        }
      });
  }

  if (raw?.interactiveResults && typeof raw.interactiveResults === 'object') {
    Object.entries(raw.interactiveResults)
      .slice(0, 60)
      .forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          interactiveResults[k] = {
            courseId: clampString(v.courseId || k, 120),
            quizChecked: Boolean(v.quizChecked),
            dragDropSolved: Boolean(v.dragDropSolved),
            scenarioSolved: Boolean(v.scenarioSolved),
            matchingSolved: Boolean(v.matchingSolved),
            mythFactSolved: Boolean(v.mythFactSolved),
            fillBlankSolved: Boolean(v.fillBlankSolved),
            flashcardsSolved: Boolean(v.flashcardsSolved),
            sortingSolved: Boolean(v.sortingSolved),
            ...(v.completedAt ? { completedAt: clampString(v.completedAt, 60) } : {})
          };
        }
      });
  }

  if (raw?.assignments && typeof raw.assignments === 'object') {
    Object.entries(raw.assignments)
      .slice(0, 60)
      .forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          assignments[k] = {
            courseId: clampString(v.courseId || k, 120),
            artifactType: v.artifactType || 'lesson-plan',
            title: clampString(v.title || '', 200),
            gradeAndDuration: clampString(v.gradeAndDuration || '', 120),
            learningObjective: clampString(v.learningObjective || '', 1500),
            activitiesAndMaterials: clampString(v.activitiesAndMaterials || '', 6000),
            assessmentMethod: clampString(v.assessmentMethod || '', 600),
            ...(v.attachmentName
              ? { attachmentName: clampString(v.attachmentName, 180) }
              : {}),
            submittedAt: clampString(v.submittedAt || '', 80)
          };
        }
      });
  }

  return { preAssessments, interactiveResults, assignments };
}

function sanitizeVideoCheckpointsForCloud(
  raw?: VideoCheckpointMap
): VideoCheckpointMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: VideoCheckpointMap = {};
  Object.entries(raw)
    .slice(0, 180)
    .forEach(([lessonId, state]) => {
      if (state && typeof state === 'object') {
        result[clampString(lessonId, 120)] = {
          maxWatchedSec: Math.max(0, Math.round(Number(state.maxWatchedSec) || 0)),
          answeredIds: clampStringList(
            Array.isArray(state.answeredIds) ? state.answeredIds : [],
            12
          )
        };
      }
    });
  return result;
}

export async function createInitialUserAndProgress(
  user: User,
  localProgress: LearnerProgress
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const progressPath = `users/${user.uid}/progress/main`;

  const displayName =
    clampString(localProgress.learnerName, 120) ||
    clampString(user.displayName ?? '', 120) ||
    'সম্মানিত শিক্ষক';
  const email = clampString(user.email ?? '', 254);
  const designation = clampString(localProgress.designation, 120);
  const schoolName = clampString(localProgress.schoolName, 160);
  const photoUrl = user.photoURL ? clampString(user.photoURL, 500) : undefined;

  const profilePayload: Record<string, unknown> = {
    uid: user.uid,
    email,
    displayName,
    designation,
    schoolName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  if (photoUrl) {
    profilePayload.photoUrl = photoUrl;
  }

  const progressPayload: Record<string, unknown> = {
    userId: user.uid,
    completedLessonIds: clampStringList(localProgress.completedLessonIds, 200),
    readMaterialIds: clampStringList(localProgress.readMaterialIds, 200),
    registeredSessionIds: clampStringList(localProgress.registeredSessionIds, 50),
    quizResults: clampRecord(localProgress.quizResults, 100),
    unlockedAchievementDates: clampRecord(
      localProgress.unlockedAchievementDates,
      40
    ),
    lessonNotes: clampRecord(localProgress.lessonNotes, 200),
    studySecondsByDate: clampRecord(localProgress.studySecondsByDate, 366),
    activityCountByDate: clampRecord(localProgress.activityCountByDate, 366),
    helpfulDiscussionIds: clampStringList(
      localProgress.helpfulDiscussionIds ?? [],
      200
    ),
    pathwayProgress: sanitizePathwayProgressForCloud(localProgress.pathwayProgress),
    videoCheckpoints: sanitizeVideoCheckpointsForCloud(localProgress.videoCheckpoints),
    institutionId: clampString(localProgress.institutionId ?? '', 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', user.uid), profilePayload);
    batch.set(doc(db, 'users', user.uid, 'progress', 'main'), progressPayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${userPath} & ${progressPath}`
    );
  }
}

export async function createInitialProgressDoc(
  uid: string,
  localProgress: LearnerProgress
): Promise<void> {
  const progressPath = `users/${uid}/progress/main`;
  const progressPayload = {
    userId: uid,
    completedLessonIds: clampStringList(localProgress.completedLessonIds, 200),
    readMaterialIds: clampStringList(localProgress.readMaterialIds, 200),
    registeredSessionIds: clampStringList(localProgress.registeredSessionIds, 50),
    quizResults: clampRecord(localProgress.quizResults, 100),
    unlockedAchievementDates: clampRecord(
      localProgress.unlockedAchievementDates,
      40
    ),
    lessonNotes: clampRecord(localProgress.lessonNotes, 200),
    studySecondsByDate: clampRecord(localProgress.studySecondsByDate, 366),
    activityCountByDate: clampRecord(localProgress.activityCountByDate, 366),
    helpfulDiscussionIds: clampStringList(
      localProgress.helpfulDiscussionIds ?? [],
      200
    ),
    pathwayProgress: sanitizePathwayProgressForCloud(localProgress.pathwayProgress),
    videoCheckpoints: sanitizeVideoCheckpointsForCloud(localProgress.videoCheckpoints),
    institutionId: clampString(localProgress.institutionId ?? '', 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'users', uid, 'progress', 'main'), progressPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, progressPath);
  }
}

export async function updateCloudUserProfile(
  uid: string,
  fields: {
    displayName: string;
    designation: string;
    schoolName: string;
    photoUrl?: string;
  }
): Promise<void> {
  const userPath = `users/${uid}`;
  const payload: Record<string, unknown> = {
    displayName: clampString(fields.displayName, 120) || 'সম্মানিত শিক্ষক',
    designation: clampString(fields.designation, 120),
    schoolName: clampString(fields.schoolName, 160),
    updatedAt: serverTimestamp()
  };
  if (fields.photoUrl) {
    payload.photoUrl = clampString(fields.photoUrl, 500);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function updateCloudLearnerProgress(
  uid: string,
  progress: LearnerProgress
): Promise<void> {
  const progressPath = `users/${uid}/progress/main`;
  try {
    await updateDoc(doc(db, 'users', uid, 'progress', 'main'), {
      completedLessonIds: clampStringList(progress.completedLessonIds, 200),
      readMaterialIds: clampStringList(progress.readMaterialIds, 200),
      registeredSessionIds: clampStringList(progress.registeredSessionIds, 50),
      quizResults: clampRecord(progress.quizResults, 100),
      unlockedAchievementDates: clampRecord(
        progress.unlockedAchievementDates,
        40
      ),
      lessonNotes: clampRecord(progress.lessonNotes, 200),
      studySecondsByDate: clampRecord(progress.studySecondsByDate, 366),
      activityCountByDate: clampRecord(progress.activityCountByDate, 366),
      helpfulDiscussionIds: clampStringList(
        progress.helpfulDiscussionIds ?? [],
        200
      ),
      pathwayProgress: sanitizePathwayProgressForCloud(progress.pathwayProgress),
      videoCheckpoints: sanitizeVideoCheckpointsForCloud(progress.videoCheckpoints),
      institutionId: clampString(progress.institutionId ?? '', 128),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, progressPath);
  }
}

export const SUPER_ADMIN_EMAIL = 'aayat6666@gmail.com';
export const ADMIN_EMAIL = SUPER_ADMIN_EMAIL;

export function isSuperAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
  );
}

export function isVerifiedAdminUser(user: User | null): boolean {
  return isSuperAdminUser(user);
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

export async function saveCloudCourse(
  uid: string,
  course: CustomCourseRecord,
  isNew: boolean
): Promise<void> {
  const courseId = sanitizeId(course.id, 'course');
  const coursePath = `courses/${courseId}`;

  const normalizedCourseCategory = normalizeCourseCategory(course.category);
  const baseFields: Record<string, unknown> = {
    title: clampString(course.title, 160) || 'নতুন প্রশিক্ষণ কোর্স',
    subtitle: clampString(course.subtitle, 240),
    category: normalizedCourseCategory,
    categoryLabel:
      clampString(course.categoryLabel, 80) ||
      getAcademyLabel(normalizedCourseCategory),
    levelLabel: clampString(course.levelLabel, 80) || 'সকল স্তরের শিক্ষক',
    cpdHoursLabel: clampString(course.cpdHoursLabel, 60) || '৬ CPD ঘণ্টা',
    totalDurationLabel:
      clampString(course.totalDurationLabel, 80) || '২টি মডিউল · ৬ CPD ঘণ্টা',
    instructor: clampString(course.instructor, 120) || 'প্রশিক্ষক প্যানেল',
    instructorRole: clampString(course.instructorRole, 160),
    imagePath: (course.imagePath || '').slice(0, 100000),
    description: clampString(course.description, 1500) || 'কোর্সের সংক্ষিপ্ত বিবরণ',
    lessons: (course.lessons ?? []).slice(0, 25),
    quiz: (course.quiz ?? []).slice(0, 30),
    published: Boolean(course.published),
    updatedAt: serverTimestamp()
  };

  if (course.pathwayConfig) {
    baseFields.pathwayConfig = course.pathwayConfig;
  }
  if (typeof course.orderIndex === 'number' && Number.isFinite(course.orderIndex)) {
    baseFields.orderIndex = course.orderIndex;
  }

  try {
    if (isNew) {
      await setDoc(doc(db, 'courses', courseId), {
        id: courseId,
        ...baseFields,
        createdByUid: uid,
        createdAt: serverTimestamp()
      });
    } else {
      await updateDoc(doc(db, 'courses', courseId), baseFields);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      coursePath
    );
  }
}

export async function saveCloudModuleLayout(
  uid: string,
  layout: ModuleLayoutConfig
): Promise<void> {
  const layoutPath = 'siteConfig/moduleLayout';
  try {
    await setDoc(doc(db, 'siteConfig', 'moduleLayout'), {
      orderedIds: clampStringList(layout.orderedIds, 150),
      hiddenCourseIds: clampStringList(layout.hiddenCourseIds, 150),
      updatedByUid: uid,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, layoutPath);
  }
}

export async function deleteCloudCourse(courseId: string): Promise<void> {
  const safeId = sanitizeId(courseId, 'course');
  const coursePath = `courses/${safeId}`;
  try {
    await deleteDoc(doc(db, 'courses', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, coursePath);
  }
}

export async function saveCloudMaterial(
  uid: string,
  material: UploadedMaterialItem,
  isNew: boolean
): Promise<void> {
  const materialId = sanitizeId(material.id, 'mat');
  const materialPath = `materials/${materialId}`;

  const normalizedMaterialCategory = normalizeCourseCategory(material.category);
  const baseFields = {
    courseId: sanitizeId(material.courseId, 'tpack-digital-teaching'),
    courseTitle: clampString(material.courseTitle, 160) || 'TPACK Academy কোর্স',
    category: normalizedMaterialCategory,
    categoryLabel:
      clampString(material.categoryLabel, 80) ||
      getAcademyLabel(normalizedMaterialCategory),
    title: clampString(material.title, 160) || 'প্রশিক্ষণ উপকরণ',
    formatLabel: clampString(material.formatLabel, 60) || 'হ্যান্ডআউট',
    readTime: clampString(material.readTime, 40) || '৫ মিনিট পাঠ',
    summary: clampString(material.summary, 2000) || 'প্রশিক্ষণ উপকরণের সারসংক্ষেপ',
    keyPoints: (material.keyPoints ?? [])
      .map((p) => clampString(p, 240))
      .filter(Boolean)
      .slice(0, 20),
    actionChecklist: (material.actionChecklist ?? [])
      .map((p) => clampString(p, 240))
      .filter(Boolean)
      .slice(0, 20),
    classroomActivity: {
      gradeLevel: clampString(
        material.classroomActivity?.gradeLevel || 'সকল শ্রেণি',
        120
      ),
      duration: clampString(
        material.classroomActivity?.duration || '৪৫ মিনিট',
        120
      ),
      objective: clampString(
        material.classroomActivity?.objective || 'শ্রেণিকক্ষ প্রয়োগ',
        400
      )
    },
    attachmentName: clampString(material.attachmentName, 180),
    attachmentContent: (material.attachmentContent || '').slice(0, 50000),
    attachmentMimeType: clampString(material.attachmentMimeType, 100),
    videoSourceType:
      material.videoSourceType === 'link' || material.videoSourceType === 'upload'
        ? material.videoSourceType
        : 'none',
    videoUrl:
      material.videoSourceType === 'link'
        ? sanitizeSafeMediaUrl(material.videoUrl).slice(0, 1000)
        : '',
    videoFileName:
      material.videoSourceType === 'upload'
        ? clampString(material.videoFileName ?? '', 180)
        : '',
    videoFileSizeLabel:
      material.videoSourceType === 'upload'
        ? clampString(material.videoFileSizeLabel ?? '', 40)
        : '',
    videoMimeType:
      material.videoSourceType === 'upload'
        ? clampString(material.videoMimeType ?? '', 100)
        : '',
    published: Boolean(material.published),
    updatedAt: serverTimestamp()
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'materials', materialId), {
        id: materialId,
        ...baseFields,
        createdByUid: uid,
        createdAt: serverTimestamp()
      });
    } else {
      await updateDoc(doc(db, 'materials', materialId), baseFields);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      materialPath
    );
  }
}

export async function deleteCloudMaterial(materialId: string): Promise<void> {
  const safeId = sanitizeId(materialId, 'mat');
  const materialPath = `materials/${safeId}`;
  try {
    await deleteDoc(doc(db, 'materials', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, materialPath);
  }
}

export async function ensureInitialUserAccess(
  user: User,
  accessConfig: AccessControlConfig
): Promise<void> {
  const safeUid = sanitizeId(user.uid, 'user');
  const accessPath = `userAccess/${safeUid}`;
  const nowMs = Date.now();
  const trialDays = Math.max(1, Math.min(14, accessConfig.freeTrialDays || 7));
  const trialEndsAtMs = nowMs + trialDays * 86400000;
  const email = (user.email ?? '').trim().slice(0, 254);
  const displayName =
    clampString(user.displayName ?? '', 120) || 'সম্মানিত শিক্ষক';

  try {
    await setDoc(doc(db, 'userAccess', safeUid), {
      uid: safeUid,
      email,
      displayName,
      planTier: 'free_trial',
      trialStartedAtMs: nowMs,
      trialEndsAtMs,
      proActivatedAtMs: 0,
      proExpiresAtMs: 0,
      allowFullOverride: false,
      customNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, accessPath);
  }
}

export async function saveCloudAccessControl(
  uid: string,
  config: AccessControlConfig
): Promise<void> {
  const path = 'siteConfig/accessControl';
  try {
    await setDoc(doc(db, 'siteConfig', 'accessControl'), {
      freeTrialDays: Math.max(1, Math.min(60, Math.round(config.freeTrialDays))),
      freeTrialMaxModules: Math.max(
        1,
        Math.min(50, Math.round(config.freeTrialMaxModules))
      ),
      freeTrialAllowVideos: Boolean(config.freeTrialAllowVideos),
      freeTrialAllowMaterialsDownload: Boolean(
        config.freeTrialAllowMaterialsDownload
      ),
      freeTrialAllowQuiz: Boolean(config.freeTrialAllowQuiz),
      freeTrialAllowCertificate: Boolean(config.freeTrialAllowCertificate),
      annualPriceBdt: Math.max(
        0,
        Math.min(100000, Math.round(config.annualPriceBdt))
      ),
      annualDurationDays: Math.max(
        30,
        Math.min(1095, Math.round(config.annualDurationDays))
      ),
      paymentInstructions: clampString(config.paymentInstructions, 1000),
      maintenanceMode: Boolean(config.maintenanceMode),
      updatedByUid: uid,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpdateUserAccess(
  targetUserId: string,
  patch: {
    displayName?: string;
    planTier: UserPlanTier;
    trialStartedAtMs: number;
    trialEndsAtMs: number;
    proActivatedAtMs: number;
    proExpiresAtMs: number;
    allowFullOverride: boolean;
    customNote: string;
  }
): Promise<void> {
  const safeUid = sanitizeId(targetUserId, 'user');
  const path = `userAccess/${safeUid}`;
  const updateFields: Record<string, unknown> = {
    planTier: patch.planTier,
    trialStartedAtMs: Math.max(0, Math.round(patch.trialStartedAtMs)),
    trialEndsAtMs: Math.max(0, Math.round(patch.trialEndsAtMs)),
    proActivatedAtMs: Math.max(0, Math.round(patch.proActivatedAtMs)),
    proExpiresAtMs: Math.max(0, Math.round(patch.proExpiresAtMs)),
    allowFullOverride: Boolean(patch.allowFullOverride),
    customNote: clampString(patch.customNote, 500),
    updatedAt: serverTimestamp()
  };
  if (patch.displayName && patch.displayName.trim()) {
    updateFields.displayName = clampString(patch.displayName, 120);
  }
  try {
    await updateDoc(doc(db, 'userAccess', safeUid), updateFields);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPaymentRequest(
  user: User,
  payload: {
    userName: string;
    method: PaymentMethodType;
    senderPhone: string;
    transactionId: string;
    amountBdt: number;
    note: string;
    gatewayProvider?: string;
    gatewayReference?: string;
    gatewaySignature?: string;
  }
): Promise<void> {
  const reqId = sanitizeId(
    `pay-${user.uid.slice(0, 8)}-${Date.now().toString(36)}`,
    'pay'
  );
  const path = `paymentRequests/${reqId}`;
  const email = (user.email ?? '').trim().slice(0, 254);

  const docData: Record<string, unknown> = {
    id: reqId,
    userId: user.uid,
    userEmail: email,
    userName:
      clampString(payload.userName, 120) ||
      clampString(user.displayName ?? '', 120) ||
      'সম্মানিত শিক্ষক',
    method: payload.method,
    senderPhone: clampString(payload.senderPhone, 30),
    transactionId: clampString(payload.transactionId, 80),
    amountBdt: Math.max(1, Math.min(100000, Math.round(payload.amountBdt))),
    note: clampString(payload.note, 400),
    status: 'pending',
    reviewedByUid: '',
    reviewNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (payload.gatewayProvider) {
    docData.gatewayProvider = clampString(payload.gatewayProvider, 60);
  }
  if (payload.gatewayReference) {
    docData.gatewayReference = clampString(payload.gatewayReference, 120);
  }
  if (payload.gatewaySignature) {
    docData.gatewaySignature = clampString(payload.gatewaySignature, 200);
  }

  try {
    await setDoc(doc(db, 'paymentRequests', reqId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewPaymentRequestAndGrantPro(
  adminUid: string,
  req: PaymentRequestRecord,
  approve: boolean,
  durationDays: number,
  reviewNote: string,
  existingUserAccess?: UserAccessRecord
): Promise<void> {
  const safeReqId = sanitizeId(req.id, 'pay');
  const safeUserId = sanitizeId(req.userId, 'user');
  const nowMs = Date.now();
  const proExpiresAtMs =
    nowMs + Math.max(30, Math.min(1095, durationDays)) * 86400000;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'paymentRequests', safeReqId), {
      status: approve ? 'approved' : 'rejected',
      reviewedByUid: adminUid,
      reviewNote: clampString(reviewNote, 400),
      updatedAt: serverTimestamp()
    });

    if (approve) {
      const accessRef = doc(db, 'userAccess', safeUserId);
      if (existingUserAccess) {
        batch.update(accessRef, {
          planTier: 'annual_pro',
          proActivatedAtMs: nowMs,
          proExpiresAtMs,
          allowFullOverride: false,
          customNote: `৳${req.amountBdt} (${req.method} TrxID: ${req.transactionId}) অনুমোদিত`,
          updatedAt: serverTimestamp()
        });
      } else {
        batch.set(accessRef, {
          uid: safeUserId,
          email: clampString(req.userEmail, 254),
          displayName: clampString(req.userName, 120) || 'সম্মানিত শিক্ষক',
          planTier: 'annual_pro',
          trialStartedAtMs: nowMs,
          trialEndsAtMs: nowMs + 7 * 86400000,
          proActivatedAtMs: nowMs,
          proExpiresAtMs,
          allowFullOverride: false,
          customNote: `৳${req.amountBdt} (${req.method} TrxID: ${req.transactionId}) অনুমোদিত`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `paymentRequests/${safeReqId}`
    );
  }
}

export async function grantModuleManagerRole(
  adminUid: string,
  target: { uid: string; email: string; displayName: string }
): Promise<void> {
  const safeUid = sanitizeId(target.uid, 'admin');
  const path = `admins/${safeUid}`;
  const payload: AdminRoleRecord = {
    uid: safeUid,
    email: clampString(target.email, 254),
    displayName: clampString(target.displayName, 120) || 'মডিউল ম্যানেজার',
    role: 'module_manager',
    grantedByUid: adminUid
  };
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeModuleManagerRole(targetUid: string): Promise<void> {
  const safeUid = sanitizeId(targetUid, 'admin');
  const path = `admins/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishVerifiedCertificate(
  uid: string,
  cert: {
    certificateId: string;
    recipientName: string;
    designation: string;
    schoolName: string;
    courseId: string;
    courseTitle: string;
    academyLabel: string;
    cpdHoursLabel: string;
    score: number;
    total: number;
    percentage: number;
    issuedAtLabel: string;
  }
): Promise<void> {
  const certId = sanitizeId(cert.certificateId, 'cert');
  const path = `verifiedCertificates/${certId}`;
  const ref = doc(db, 'verifiedCertificates', certId);
  const mutableFields = {
    recipientName: clampString(cert.recipientName, 120) || 'সম্মানিত শিক্ষক',
    designation: clampString(cert.designation, 120),
    schoolName: clampString(cert.schoolName, 160),
    courseTitle: clampString(cert.courseTitle, 160) || 'TPACK Academy কোর্স',
    academyLabel: clampString(cert.academyLabel, 120),
    cpdHoursLabel: clampString(cert.cpdHoursLabel, 60),
    score: Math.max(0, Math.min(100, Math.round(cert.score))),
    total: Math.max(1, Math.min(100, Math.round(cert.total))),
    percentage: Math.max(0, Math.min(100, Math.round(cert.percentage))),
    issuedAtLabel: clampString(cert.issuedAtLabel, 80),
    updatedAt: serverTimestamp()
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData?.userId === uid) {
        await updateDoc(ref, mutableFields);
      }
      return;
    }

    await setDoc(ref, {
      certificateId: certId,
      userId: uid,
      courseId: sanitizeId(cert.courseId, 'course'),
      ...mutableFields,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchVerifiedCertificate(
  certificateId: string
): Promise<Omit<VerifiedCertificateRecord, 'userId'> | null> {
  const cleaned = certificateId.trim().replace(/[^a-zA-Z0-9_\-]/g, '');
  if (!cleaned) return null;
  const path = `verifiedCertificates/${cleaned}`;
  try {
    const snap = await getDoc(doc(db, 'verifiedCertificates', cleaned));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      certificateId:
        typeof data.certificateId === 'string' ? data.certificateId : cleaned,
      recipientName:
        typeof data.recipientName === 'string'
          ? data.recipientName
          : 'সম্মানিত শিক্ষক',
      designation:
        typeof data.designation === 'string' ? data.designation : '',
      schoolName: typeof data.schoolName === 'string' ? data.schoolName : '',
      courseId: typeof data.courseId === 'string' ? data.courseId : '',
      courseTitle:
        typeof data.courseTitle === 'string' ? data.courseTitle : '',
      academyLabel:
        typeof data.academyLabel === 'string' ? data.academyLabel : '',
      cpdHoursLabel:
        typeof data.cpdHoursLabel === 'string' ? data.cpdHoursLabel : '',
      score: typeof data.score === 'number' ? data.score : 0,
      total: typeof data.total === 'number' ? data.total : 1,
      percentage: typeof data.percentage === 'number' ? data.percentage : 0,
      issuedAtLabel:
        typeof data.issuedAtLabel === 'string' ? data.issuedAtLabel : '',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now()
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitCloudAssignment(
  user: User,
  payload: {
    submission: PracticalAssignmentSubmission;
    courseTitle: string;
    userName: string;
    schoolName: string;
  }
): Promise<string> {
  const safeCourseId = sanitizeId(payload.submission.courseId, 'course');
  const submissionId = sanitizeId(`${user.uid}_${safeCourseId}`, 'assign');
  const path = `assignmentSubmissions/${submissionId}`;
  const ref = doc(db, 'assignmentSubmissions', submissionId);
  const email = (user.email ?? '').trim().slice(0, 254);

  const mutableFields = {
    userName:
      clampString(payload.userName, 120) ||
      clampString(user.displayName ?? '', 120) ||
      'সম্মানিত শিক্ষক',
    schoolName: clampString(payload.schoolName, 160),
    courseTitle: clampString(payload.courseTitle, 160) || 'TPACK কোর্স',
    artifactType: payload.submission.artifactType,
    title: clampString(payload.submission.title, 200) || 'শ্রেণিকক্ষ অ্যাসাইনমেন্ট',
    gradeAndDuration: clampString(payload.submission.gradeAndDuration, 120),
    learningObjective: clampString(payload.submission.learningObjective, 1500),
    activitiesAndMaterials: clampString(
      payload.submission.activitiesAndMaterials,
      6000
    ),
    assessmentMethod: clampString(payload.submission.assessmentMethod, 600),
    attachmentName: clampString(payload.submission.attachmentName ?? '', 180),
    submittedAt: clampString(payload.submission.submittedAt, 80),
    status: 'submitted' as AssignmentReviewStatus,
    updatedAt: serverTimestamp()
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: submissionId,
        userId: user.uid,
        userEmail: email,
        courseId: safeCourseId,
        ...mutableFields,
        mentorScore: 0,
        mentorFeedback: '',
        reviewedByUid: '',
        reviewedByName: '',
        reviewedAt: '',
        createdAt: serverTimestamp()
      });
    }
    return submissionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewCloudAssignment(params: {
  submissionId: string;
  reviewerUid: string;
  reviewerName: string;
  status: 'approved' | 'needs_revision';
  mentorScore: number;
  mentorFeedback: string;
}): Promise<void> {
  const safeId = sanitizeId(params.submissionId, 'assign');
  const path = `assignmentSubmissions/${safeId}`;
  try {
    await updateDoc(doc(db, 'assignmentSubmissions', safeId), {
      status: params.status,
      mentorScore: Math.max(0, Math.min(100, Math.round(params.mentorScore))),
      mentorFeedback: clampString(params.mentorFeedback, 1500),
      reviewedByUid: params.reviewerUid,
      reviewedByName: clampString(params.reviewerName, 120) || 'মডিউল মেন্টর',
      reviewedAt: new Date().toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      }),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function generateInstitutionJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `TPACK-${suffix}`;
}

export async function createInstitutionWorkspace(
  headUser: User,
  payload: {
    name: string;
    eiinOrCode: string;
    district: string;
    headTeacherName: string;
    designation: string;
    memberMetrics: {
      completedLessonsCount: number;
      totalStudyMinutes: number;
      passedQuizzesCount: number;
      avgQuizPercentage: number;
      certificatesCount: number;
    };
  }
): Promise<{ institutionId: string; joinCode: string }> {
  const institutionId = sanitizeId(
    `inst-${headUser.uid.slice(0, 6)}-${Date.now().toString(36)}`,
    'inst'
  );
  const joinCode = generateInstitutionJoinCode();
  const headName =
    clampString(payload.headTeacherName, 120) ||
    clampString(headUser.displayName ?? '', 120) ||
    'প্রধান শিক্ষক';
  const instName = clampString(payload.name, 160);
  const district = clampString(payload.district, 80);
  const email = clampString(headUser.email ?? '', 254);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'institutions', institutionId), {
      id: institutionId,
      name: instName,
      eiinOrCode: clampString(payload.eiinOrCode, 40),
      district,
      joinCode,
      headTeacherUid: headUser.uid,
      headTeacherName: headName,
      headTeacherEmail: email,
      seatPlan: 'standard',
      maxSeats: 30,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    batch.set(doc(db, 'institutionJoinCodes', joinCode), {
      joinCode,
      institutionId,
      institutionName: instName,
      district,
      seatPlan: 'standard',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    batch.set(doc(db, 'institutions', institutionId, 'members', headUser.uid), {
      uid: headUser.uid,
      institutionId,
      displayName: headName,
      designation: clampString(payload.designation, 120) || 'প্রধান শিক্ষক',
      role: 'head_teacher',
      seatStatus: 'active',
      completedLessonsCount: Math.max(0, payload.memberMetrics.completedLessonsCount),
      totalStudyMinutes: Math.max(0, payload.memberMetrics.totalStudyMinutes),
      passedQuizzesCount: Math.max(0, payload.memberMetrics.passedQuizzesCount),
      avgQuizPercentage: Math.max(
        0,
        Math.min(100, payload.memberMetrics.avgQuizPercentage)
      ),
      certificatesCount: Math.max(0, payload.memberMetrics.certificatesCount),
      lastActiveAtMs: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    await batch.commit();
    return { institutionId, joinCode };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `institutions/${institutionId}`
    );
  }
}

export async function joinInstitutionByCode(
  user: User,
  rawJoinCode: string,
  profile: {
    displayName: string;
    designation: string;
    completedLessonsCount: number;
    totalStudyMinutes: number;
    passedQuizzesCount: number;
    avgQuizPercentage: number;
    certificatesCount: number;
  }
): Promise<{ institutionId: string; institutionName: string } | null> {
  const code = rawJoinCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, 20);
  if (!code) return null;

  try {
    const codeSnap = await getDoc(doc(db, 'institutionJoinCodes', code));
    if (!codeSnap.exists()) return null;
    const codeData = codeSnap.data() as Record<string, unknown>;
    if (codeData.active === false) return null;

    const institutionId =
      typeof codeData.institutionId === 'string' ? codeData.institutionId : '';
    const institutionName =
      typeof codeData.institutionName === 'string'
        ? codeData.institutionName
        : 'বিদ্যালয়';
    if (!institutionId) return null;

    const memberRef = doc(db, 'institutions', institutionId, 'members', user.uid);
    const existingMember = await getDoc(memberRef);

    if (existingMember.exists()) {
      await updateDoc(memberRef, {
        displayName:
          clampString(profile.displayName, 120) ||
          clampString(user.displayName ?? '', 120) ||
          'শিক্ষক',
        designation: clampString(profile.designation, 120),
        completedLessonsCount: Math.max(0, profile.completedLessonsCount),
        totalStudyMinutes: Math.max(0, profile.totalStudyMinutes),
        passedQuizzesCount: Math.max(0, profile.passedQuizzesCount),
        avgQuizPercentage: Math.max(0, Math.min(100, profile.avgQuizPercentage)),
        certificatesCount: Math.max(0, profile.certificatesCount),
        lastActiveAtMs: Date.now(),
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(memberRef, {
        uid: user.uid,
        institutionId,
        displayName:
          clampString(profile.displayName, 120) ||
          clampString(user.displayName ?? '', 120) ||
          'শিক্ষক',
        designation: clampString(profile.designation, 120),
        role: 'teacher',
        seatStatus: 'active',
        completedLessonsCount: Math.max(0, profile.completedLessonsCount),
        totalStudyMinutes: Math.max(0, profile.totalStudyMinutes),
        passedQuizzesCount: Math.max(0, profile.passedQuizzesCount),
        avgQuizPercentage: Math.max(0, Math.min(100, profile.avgQuizPercentage)),
        certificatesCount: Math.max(0, profile.certificatesCount),
        lastActiveAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    return { institutionId, institutionName };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `institutionJoinCodes/${code}`
    );
  }
}

export async function updateInstitutionMemberMetrics(
  institutionId: string,
  uid: string,
  metrics: {
    displayName: string;
    designation: string;
    completedLessonsCount: number;
    totalStudyMinutes: number;
    passedQuizzesCount: number;
    avgQuizPercentage: number;
    certificatesCount: number;
  }
): Promise<void> {
  const safeInstId = sanitizeId(institutionId, 'inst');
  const safeUid = sanitizeId(uid, 'user');
  const path = `institutions/${safeInstId}/members/${safeUid}`;
  try {
    await updateDoc(doc(db, 'institutions', safeInstId, 'members', safeUid), {
      displayName: clampString(metrics.displayName, 120) || 'শিক্ষক',
      designation: clampString(metrics.designation, 120),
      completedLessonsCount: Math.max(0, Math.min(2000, metrics.completedLessonsCount)),
      totalStudyMinutes: Math.max(0, Math.min(500000, metrics.totalStudyMinutes)),
      passedQuizzesCount: Math.max(0, Math.min(500, metrics.passedQuizzesCount)),
      avgQuizPercentage: Math.max(0, Math.min(100, metrics.avgQuizPercentage)),
      certificatesCount: Math.max(0, Math.min(500, metrics.certificatesCount)),
      lastActiveAtMs: Date.now(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function headTeacherToggleMemberSeat(
  institutionId: string,
  memberUid: string,
  role: 'head_teacher' | 'teacher',
  seatStatus: 'active' | 'revoked'
): Promise<void> {
  const safeInstId = sanitizeId(institutionId, 'inst');
  const safeUid = sanitizeId(memberUid, 'user');
  const path = `institutions/${safeInstId}/members/${safeUid}`;
  try {
    await updateDoc(doc(db, 'institutions', safeInstId, 'members', safeUid), {
      role,
      seatStatus,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function superAdminUpdateInstitutionPlan(
  institutionId: string,
  joinCode: string,
  seatPlan: InstitutionSeatPlan,
  maxSeats: number
): Promise<void> {
  const safeInstId = sanitizeId(institutionId, 'inst');
  const safeCode = sanitizeId(joinCode, 'TPACK');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'institutions', safeInstId), {
      seatPlan,
      maxSeats: Math.max(1, Math.min(500, Math.round(maxSeats))),
      updatedAt: serverTimestamp()
    });
    batch.update(doc(db, 'institutionJoinCodes', safeCode), {
      seatPlan,
      updatedAt: serverTimestamp()
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `institutions/${safeInstId}`
    );
  }
}
