import { ACADEMY_QUESTION_BANK } from '../data/academyQuestionBank';
import type { Course, QuizQuestion } from '../types/lms';
import type { PreAssessmentQuestionItem } from './pathwayHelpers';

const PEDAGOGICAL_DISTRACTORS: string[] = [
  'শিক্ষার্থীদের কোনো প্রশ্ন বা দলীয় আলোচনার সুযোগ না দিয়ে কেবল একটানা বক্তৃতা চালিয়ে যাওয়া',
  'পাঠের মূল ধারণা না বুঝিয়ে কেবল গাইড বইয়ের উত্তর মুখস্থ করতে বাধ্য করা',
  'ক্লাস চলাকালীন কোনো মূল্যায়ন না করে সব যাচাই বার্ষিক পরীক্ষার জন্য তুলে রাখা',
  'বাস্তব উদাহরণ বা ভিজ্যুয়াল সহায়তা ছাড়াই দ্রুত পৃষ্ঠা পড়ে পাঠ শেষ করা',
  'পিছিয়ে পড়া শিক্ষার্থীদের অংশগ্রহণ বাদ দিয়ে কেবল প্রথম সারির শিক্ষার্থীদের নিয়ে আগানো',
  'শিক্ষার্থীর ব্যক্তিগত আগ্রহ ও সক্ষমতা বিবেচনা না করে সবার ওপর একই গতানুগতিক কাজ চাপিয়ে দেওয়া',
  'গঠনমূলক ফিডব্যাক না দিয়ে কেবল খাতায় নম্বর বসিয়ে দায়িত্ব শেষ করা',
  'প্রযুক্তি বা উপকরণের শিখন-উদ্দেশ্য ছাড়াই কেবল আনুষ্ঠানিকতা হিসেবে তা প্রদর্শন করা'
];

// Tracks recent Pre-Test question IDs per course in the current session so
// Post-Test avoids repeating the exact same items when possible.
const recentPreTestIdsByCourse = new Map<string, Set<string>>();

export function recordPreTestQuestionIds(courseId: string, ids: string[]) {
  recentPreTestIdsByCourse.set(courseId, new Set(ids));
}

function getRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = getRandomInt(i + 1);
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

/**
 * Randomizes option positions (A/B/C/D) for a question while accurately remapping correctIndex.
 */
export function shuffleQuestionOptions<
  T extends { options: string[]; correctIndex: number }
>(question: T): T {
  const indexed = question.options.map((text, idx) => ({
    text,
    isCorrect: idx === question.correctIndex
  }));
  const shuffled = shuffleArray(indexed);
  const newCorrectIdx = shuffled.findIndex((item) => item.isCorrect);
  return {
    ...question,
    options: shuffled.map((item) => item.text),
    correctIndex: newCorrectIdx >= 0 ? newCorrectIdx : 0
  };
}

function pickDistractors(excludeText: string, count = 3): string[] {
  const cleanExclude = excludeText.trim().toLowerCase();
  const candidates = shuffleArray(
    PEDAGOGICAL_DISTRACTORS.filter((d) => d.trim().toLowerCase() !== cleanExclude)
  );
  return candidates.slice(0, count);
}

/**
 * Generates high-density, course-specific MCQs directly from the course's lessons,
 * chapters, keyPoints, formulas, and actionChecklists so every course has a deep
 * unique pool before drawing randomized sets.
 */
function buildCourseLessonDerivedQuestions(course: Course): QuizQuestion[] {
  const generated: QuizQuestion[] = [];
  const cleanCourseTitle = course.title.replace(/^[০-৯]+\s*·\s*/, '').trim();

  course.lessons.forEach((lesson, lIdx) => {
    // 1. Chapter comprehension question
    const ch = lesson.chapters[0];
    if (ch && ch.caption && ch.caption.trim().length > 15) {
      const distractors = pickDistractors(ch.caption, 3);
      generated.push({
        id: `${course.id}-gen-ch-${lIdx}`,
        question: `“${lesson.title}” পাঠের ‘${ch.title}’ অংশে কোন ধারণাটি সবচেয়ে যথার্থ?`,
        options: [ch.caption.trim(), ...distractors],
        correctIndex: 0,
        explanation: `${ch.title}: ${ch.caption}`
      });
    }

    // 2. Second chapter if available
    const ch2 = lesson.chapters[1];
    if (ch2 && ch2.caption && ch2.caption.trim().length > 15) {
      const distractors = pickDistractors(ch2.caption, 3);
      generated.push({
        id: `${course.id}-gen-ch2-${lIdx}`,
        question: `‘${cleanCourseTitle}’ মডিউলের ‘${ch2.title}’ প্রয়োগে শিক্ষকের সঠিক দৃষ্টিভঙ্গি কোনটি?`,
        options: [ch2.caption.trim(), ...distractors],
        correctIndex: 0,
        explanation: `${ch2.title}: ${ch2.caption}`
      });
    }

    // 3. KeyPoint application question
    const kp = lesson.material.keyPoints[0];
    if (kp && kp.trim().length > 15) {
      const distractors = pickDistractors(kp, 3);
      generated.push({
        id: `${course.id}-gen-kp-${lIdx}`,
        question: `“${lesson.material.title}” নির্দেশিকা অনুসারে শ্রেণিকক্ষ শিক্ষণকে কার্যকর করার মূল কৌশল কোনটি?`,
        options: [kp.trim(), ...distractors],
        correctIndex: 0,
        explanation: lesson.material.summary
      });
    }

    // 4. Formula / Framework metric question (when present)
    if (lesson.material.formulaOrMetric) {
      const f = lesson.material.formulaOrMetric;
      const distractors = pickDistractors(f.note, 3);
      generated.push({
        id: `${course.id}-gen-fm-${lIdx}`,
        question: `‘${f.label}’ (${f.expression}) অনুযায়ী শ্রেণিকক্ষে কোন বিষয়টি নিশ্চিত করা আবশ্যক?`,
        options: [f.note.trim(), ...distractors],
        correctIndex: 0,
        explanation: `${f.label}: ${f.expression} — ${f.note}`
      });
    }

    // 5. Classroom checklist / objective question
    const action = lesson.material.actionChecklist[0];
    if (action && action.trim().length > 12) {
      const distractors = pickDistractors(action, 3);
      generated.push({
        id: `${course.id}-gen-act-${lIdx}`,
        question: `‘${lesson.material.classroomActivity.gradeLevel}’ শ্রেণিতে “${lesson.title}” বাস্তবায়নে শিক্ষকের করণীয় কোনটি?`,
        options: [action.trim(), ...distractors],
        correctIndex: 0,
        explanation: `লক্ষ্য: ${lesson.material.classroomActivity.objective}`
      });
    }
  });

  // Include admin micro-quiz if configured
  const micro = course.pathwayConfig?.interactiveMicroQuiz;
  if (micro && micro.question.trim() && micro.options.length >= 2) {
    generated.push({
      id: `${course.id}-gen-micro`,
      question: micro.question.trim(),
      options: micro.options,
      correctIndex: micro.correctIndex,
      explanation: micro.explanation
    });
  }

  return generated;
}

function deduplicateByPrompt<T extends { question?: string; prompt?: string }>(
  items: T[]
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = (item.question ?? item.prompt ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Draws `count` (default 5) truly randomized Pre-Assessment questions for a course.
 * Combines custom admin preAssessmentQuestions (if any), lesson-derived diagnostic questions,
 * course quiz items, and Academy-level pedagogical questions, with shuffled options.
 */
export function drawRandomPreAssessmentQuestions(
  course: Course,
  count = 5
): PreAssessmentQuestionItem[] {
  const customPre = (course.pathwayConfig?.preAssessmentQuestions ?? [])
    .filter((q) => q.prompt.trim().length > 0 && q.options.length >= 2)
    .map((q) => ({ ...q }));

  const lessonDerivedAsPre: PreAssessmentQuestionItem[] =
    buildCourseLessonDerivedQuestions(course).map((q) => ({
      id: `pre-${q.id}`,
      prompt: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      diagnosticNote: q.explanation
    }));

  const academyAsPre: PreAssessmentQuestionItem[] = (
    ACADEMY_QUESTION_BANK[course.category] ?? []
  ).map((q) => ({
    id: `pre-${q.id}`,
    prompt: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
    diagnosticNote: q.explanation
  }));

  const courseQuizAsPre: PreAssessmentQuestionItem[] = course.quiz.map((q) => ({
    id: `pre-${q.id}`,
    prompt: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
    diagnosticNote: q.explanation
  }));

  // Shuffle within each tier so every user gets a fresh mix, prioritizing course-authored & lesson items
  const shuffledCustom = shuffleArray(customPre);
  const shuffledLesson = shuffleArray(lessonDerivedAsPre);
  const shuffledCourseQuiz = shuffleArray(courseQuizAsPre);
  const shuffledAcademy = shuffleArray(academyAsPre);

  const combined = deduplicateByPrompt([
    ...shuffledCustom,
    ...shuffledLesson.slice(0, 6),
    ...shuffledCourseQuiz.slice(0, 3),
    ...shuffledAcademy
  ]);

  // Final random pick if custom count <= count, else sample randomly from pool
  const selected =
    shuffledCustom.length >= count
      ? shuffleArray(shuffledCustom).slice(0, count)
      : [
          ...shuffledCustom,
          ...shuffleArray(
            combined.filter((c) => !shuffledCustom.some((sc) => sc.id === c.id))
          ).slice(0, Math.max(0, count - shuffledCustom.length))
        ];

  const finalized = selected
    .slice(0, count)
    .map((q) => shuffleQuestionOptions(q));

  recordPreTestQuestionIds(
    course.id,
    finalized.map((q) => q.id.replace(/^pre-/, ''))
  );

  return finalized;
}

/**
 * Draws `count` (default 10) truly randomized Post-Assessment questions for a course.
 * Ensures everyone receives a varied subset from a ~25–30 question pool (course quiz +
 * lesson-derived questions + academy bank), avoids repeating current Pre-Test items when
 * possible, and randomizes both question order and option order.
 */
export function drawRandomPostAssessmentQuestions(
  course: Course,
  count = 10
): QuizQuestion[] {
  const recentPreIds = recentPreTestIdsByCourse.get(course.id) ?? new Set<string>();

  const primaryPool = shuffleArray(course.quiz);
  const lessonPool = shuffleArray(buildCourseLessonDerivedQuestions(course));
  const academyPool = shuffleArray(ACADEMY_QUESTION_BANK[course.category] ?? []);

  // Prefer questions NOT just seen in the active Pre-Test
  const notInPre = (q: QuizQuestion) => !recentPreIds.has(q.id);

  // Build balanced random pool: up to 4 from course.quiz, up to 4 from lessonPool, rest from academyPool & leftovers
  const chosenPrimary = primaryPool.filter(notInPre).slice(0, 4);
  const chosenLesson = lessonPool.filter(notInPre).slice(0, 4);
  const chosenAcademy = academyPool.filter(notInPre).slice(0, 4);

  const curatedMix = deduplicateByPrompt([
    ...chosenPrimary,
    ...chosenLesson,
    ...chosenAcademy,
    ...primaryPool,
    ...lessonPool,
    ...academyPool
  ]);

  // Draw `count` randomly from the top diverse pool (size >= count) so every attempt varies significantly
  const samplingPool = curatedMix.slice(0, Math.max(count + 8, 18));
  const picked = shuffleArray(samplingPool).slice(0, count);

  return picked.map((q) => shuffleQuestionOptions(q));
}

export interface WrongAnswerFeedback {
  whyWrong: string;
  correctOption: string;
  explanation: string;
}

const WRONG_REASON_RULES: { keywords: string[]; reason: string }[] = [
  {
    keywords: ['মুখস্থ', 'কপি', 'নকল', 'গাইড বই'],
    reason:
      'মুখস্থ-নির্ভরতা বা হুবহু কপি করার অভ্যাস শিক্ষার্থীর প্রকৃত অনুধাবন, সৃজনশীলতা ও বিশ্লেষণী দক্ষতা গড়ে তোলে না।'
  },
  {
    keywords: ['একটানা বক্তৃতা', 'একটানা লেকচার', 'রিডিং পড়া', 'নীরবে শুনবে', 'কথা বলতে না', 'নীরব'],
    reason:
      'শিক্ষার্থীকে নিষ্ক্রিয় রেখে একমুখী বক্তৃতা দিলে শ্রেণিকক্ষে অংশগ্রহণ ও ধারণাগত স্পষ্টতা ব্যাহত হয়।'
  },
  {
    keywords: ['শাস্তি', 'তিরস্কার', 'লজ্জা', 'বেত্রাঘাত', 'অপমান', 'বের করে', 'ভয়', 'ধমক'],
    reason:
      'শাস্তি, ভয়ভীতি বা লজ্জা দিলে শিক্ষার্থীর মানসিক নিরাপত্তা ও শেখার আগ্রহ ক্ষতিগ্রস্ত হয়।'
  },
  {
    keywords: ['বাদ দিয়ে', 'এড়িয়ে', 'আলাদা করা', 'নিরুৎসাহিত', 'বন্ধ করা', 'উপেক্ষা'],
    reason:
      'শিক্ষার্থী বা তাদের প্রশ্নকে এড়িয়ে গেলে কিংবা আলাদা করে রাখলে শিখন ঘাটতি (Learning Gap) ও বৈষম্য আরও বেড়ে যায়।'
  },
  {
    keywords: ['বার্ষিক পরীক্ষা', 'প্রস্তুতি ছাড়া', 'কোনো যাচাই', 'যাচাই ছাড়া', 'নির্দেশনা ছাড়া', 'কোনো ফলো-আপ না'],
    reason:
      'পূর্বপরিকল্পনা, নির্দেশনা ও চলমান গঠনমূলক যাচাই ছাড়া শিক্ষার্থীর তাৎক্ষণিক শিখন চাহিদা পূরণ করা সম্ভব নয়।'
  },
  {
    keywords: ['র‍্যাংকিং', 'প্রতিযোগিতা', 'হাজিরা', 'নম্বরের তালিকা', 'নম্বর বসিয়ে'],
    reason:
      'কেবল নম্বর, হাজিরা বা অসুস্থ প্রতিযোগিতার ওপর নির্ভর করলে শিক্ষার্থীর গুণগত দক্ষতা অর্জন আড়ালে থেকে যায়।'
  },
  {
    keywords: ['৩০ সেকেন্ড', '৬০ মিনিট', '২ ঘণ্টা', 'বিরতিহীন', 'সময় নষ্ট', 'সময়সীমার কোনো গুরুত্ব নেই'],
    reason:
      'অসংগতিপূর্ণ সময় ব্যবস্থাপনা বা বিরতিহীন চাপ শিক্ষার্থীর মনোযোগ ও কগনিটিভ ধারণক্ষমতা কমিয়ে দেয়।'
  },
  {
    keywords: ['গোপন', 'চুপ থাকা', 'দোষারোপ', 'উড়িয়ে দেওয়া'],
    reason:
      'সুরক্ষা-সংক্রান্ত ঝুঁকি বা আচরণগত সংকেত গোপন রাখলে কিংবা ভুক্তভোগীকে দোষারোপ করলে সংকট আরও গভীর হয়।'
  },
  {
    keywords: ['সব কাজ শিক্ষক', 'নিজেই পুরো কাজ', 'নিজে করে দেওয়া'],
    reason:
      'শিক্ষক নিজেই সম্পূর্ণ কাজ করে দিলে শিক্ষার্থীর স্বাবলম্বী হওয়া ও সমস্যা সমাধানের দক্ষতা বিকশিত হয় না।'
  },
  {
    keywords: ['সব বিষয়ে একই', 'একই গতানুগতিক', 'একই ধরনের কাজে বাধ্য', 'একই পরীক্ষা'],
    reason:
      'সকল শিক্ষার্থী ও সকল বিষয়ের চাহিদা ভিন্ন হওয়ায় একরকম গতানুগতিক পদ্ধতি সবার শিখন নিশ্চিত করতে পারে না।'
  }
];

export function buildWrongAnswerFeedback(
  chosenOption: string,
  correctOption: string,
  explanation: string
): WrongAnswerFeedback {
  const normalized = chosenOption.toLowerCase();
  const matchedRule = WRONG_REASON_RULES.find((rule) =>
    rule.keywords.some((kw) => normalized.includes(kw.toLowerCase()))
  );

  const whyWrong = matchedRule
    ? matchedRule.reason
    : `“${chosenOption}” এই প্রশ্নের প্রেক্ষাপটে সঠিক ধারণা বা কার্যকর শিক্ষণ-কৌশল নির্দেশ করে না।`;

  return {
    whyWrong,
    correctOption,
    explanation
  };
}

