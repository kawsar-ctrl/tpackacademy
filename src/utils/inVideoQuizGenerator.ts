import { ACADEMY_QUESTION_BANK } from '../data/academyQuestionBank';
import type { Course, Lesson } from '../types/lms';
import { toBengaliDigits } from './lmsHelpers';

export interface InVideoCheckpointQuiz {
  id: string;
  checkpointIndex: 0 | 1;
  triggerSec: number;
  badgeLabel: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicPlaceOptions(
  correctOption: string,
  distractors: string[],
  seedStr: string
): { options: string[]; correctIndex: number } {
  const uniqueDistractors = distractors
    .filter((d) => d && d.trim() !== correctOption.trim())
    .slice(0, 3);

  const fallbackDistractors = [
    'শিক্ষার্থীদের অংশগ্রহণ ছাড়াই একটানা বক্তৃতা দিয়ে অধ্যায় শেষ করা',
    'পূর্বজ্ঞান ও শিখনফল যাচাই না করে সরাসরি মুখস্থ লিখতে দেওয়া',
    'কোনো গঠনমূলক ফিডব্যাক বা প্রতিফলন ছাড়া পিরিয়ড সমাপ্ত করা'
  ];

  while (uniqueDistractors.length < 3) {
    const candidate = fallbackDistractors[uniqueDistractors.length];
    if (
      candidate !== correctOption &&
      !uniqueDistractors.includes(candidate)
    ) {
      uniqueDistractors.push(candidate);
    } else {
      break;
    }
  }

  const all = [correctOption, ...uniqueDistractors.slice(0, 3)];
  const seed = hashSeed(seedStr);
  const targetIdx = seed % all.length;

  // Deterministic rotation so correctIndex is distributed cleanly across 0..3
  const arranged = [...all];
  if (targetIdx !== 0) {
    const tmp = arranged[0];
    arranged[0] = arranged[targetIdx];
    arranged[targetIdx] = tmp;
  }

  return {
    options: arranged,
    correctIndex: targetIdx
  };
}

export function buildInVideoQuizzesForLesson(
  lesson: Lesson,
  course?: Course
): InVideoCheckpointQuiz[] {
  const totalSec = Math.max(60, lesson.durationSec || 180);
  const t1 = Math.max(18, Math.round(totalSec * 0.18));
  const t2 = Math.max(t1 + 24, Math.round(totalSec * 0.50));
  const t3 = Math.max(t2 + 24, Math.round(totalSec * 0.78));

  // Trigger Quiz 1 mid-Scene-2 (~34%), Trigger Quiz 2 mid-Scene-3 (~64%)
  const triggerSec1 = Math.max(20, Math.round((t1 + t2) / 2));
  const triggerSec2 = Math.min(
    totalSec - 10,
    Math.max(triggerSec1 + 20, Math.round((t2 + t3) / 2))
  );

  const lessonIdx = course
    ? Math.max(
        0,
        course.lessons.findIndex((l) => l.id === lesson.id)
      )
    : 0;

  const ch0 = lesson.chapters[0];
  const ch1 = lesson.chapters[1];
  const kp0 = lesson.material.keyPoints[0];
  const kp1 = lesson.material.keyPoints[1];
  const act0 = lesson.material.actionChecklist[0];

  // Checkpoint 1: Directly checks comprehension of first half of video (Chapter 1 / Key Point 1)
  const q1Topic = ch0?.title ?? lesson.title;
  const q1Correct =
    ch0?.caption ??
    kp0 ??
    lesson.material.summary ??
    'শিখনফল ও পেডাগজির সাথে সমন্বিত সক্রিয় শ্রেণিকক্ষ প্রয়োগ।';

  const q1Distractors = [
    'শিখনফল নির্ধারণ না করে কেবল পাঠ্যবইয়ের পৃষ্ঠা হুবহু পড়ে শোনানো',
    'শিক্ষার্থীদের প্রশ্ন করার সুযোগ বন্ধ রেখে পুরো ক্লাসে নীরবতা বজায় রাখা',
    'মূল্যায়ন ও ফিডব্যাক ছাড়াই পরের অধ্যায়ে দ্রুত চলে যাওয়া'
  ];

  // Pull a real alternate chapter/point from another lesson if available for richer distractors
  if (course) {
    const otherLessons = course.lessons.filter((l) => l.id !== lesson.id);
    if (otherLessons[0]?.chapters[0]?.caption) {
      q1Distractors[0] = otherLessons[0].chapters[0].caption;
    }
  }

  const q1Built = deterministicPlaceOptions(
    q1Correct,
    q1Distractors,
    `${lesson.id}-cp1`
  );

  const checkpoint1: InVideoCheckpointQuiz = {
    id: `${lesson.id}-popup-1`,
    checkpointIndex: 0,
    triggerSec: triggerSec1,
    badgeLabel: `পপ-আপ কুইজ ০১ · ${toBengaliDigits(Math.round((triggerSec1 / totalSec) * 100))}%`,
    question: `এই ভিডিওর আলোকে “${q1Topic}” বলতে মূলত কী বোঝায়?`,
    options: q1Built.options,
    correctIndex: q1Built.correctIndex,
    explanation:
      ch1?.caption ??
      kp0 ??
      `সঠিক! ${lesson.number}-এর মূল বক্তব্য হলো: ${q1Correct}`
  };

  // Checkpoint 2: Checks application / deeper takeaway from Course Quiz, Academy Bank, or Action Checklist
  const courseQuizzes = course?.quiz ?? [];
  const academyBank = course ? ACADEMY_QUESTION_BANK[course.category] ?? [] : [];

  let q2Question = '';
  let q2Options: string[] = [];
  let q2CorrectIndex = 0;
  let q2Explanation = '';

  if (courseQuizzes.length > 0) {
    const picked = courseQuizzes[lessonIdx % courseQuizzes.length];
    q2Question = picked.question;
    q2Options = picked.options;
    q2CorrectIndex = picked.correctIndex;
    q2Explanation = picked.explanation;
  } else if (academyBank.length > 0) {
    const picked = academyBank[lessonIdx % academyBank.length];
    q2Question = picked.question;
    q2Options = picked.options;
    q2CorrectIndex = picked.correctIndex;
    q2Explanation = picked.explanation;
  } else {
    const q2Correct =
      act0 ??
      kp1 ??
      lesson.material.classroomActivity.objective ??
      'শিক্ষার্থীদের সক্রিয় অংশগ্রহণ ও গঠনমূলক ফিডব্যাক নিশ্চিত করা';
    const q2Built = deterministicPlaceOptions(
      q2Correct,
      [
        'পাঠ শেষে কোনো যাচাই না করে কেবল বাড়ির কাজ লিখে বোর্ড মুছে ফেলা',
        'সকল শিক্ষার্থীর ভিন্ন চাহিদা উপেক্ষা করে একই গতিতে বক্তৃতা দেওয়া',
        'প্রায়োগিক অনুশীলন বাদ দিয়ে শুধু সংজ্ঞা মুখস্থ করতে বলা'
      ],
      `${lesson.id}-cp2`
    );
    q2Question = `“${lesson.title}” বাস্তবায়নে শ্রেণিকক্ষে শিক্ষকের কোন পদক্ষেপটি সবচেয়ে কার্যকর?`;
    q2Options = q2Built.options;
    q2CorrectIndex = q2Built.correctIndex;
    q2Explanation = `চমৎকার! বাস্তব প্রয়োগের জন্য: ${q2Correct}`;
  }

  const checkpoint2: InVideoCheckpointQuiz = {
    id: `${lesson.id}-popup-2`,
    checkpointIndex: 1,
    triggerSec: triggerSec2,
    badgeLabel: `পপ-আপ কুইজ ০২ · ${toBengaliDigits(Math.round((triggerSec2 / totalSec) * 100))}%`,
    question: q2Question,
    options: q2Options,
    correctIndex: q2CorrectIndex,
    explanation: q2Explanation
  };

  return [checkpoint1, checkpoint2];
}
