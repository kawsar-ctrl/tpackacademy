import { Course, ExplainerScene, Lesson } from '../types/lms';
import { toBengaliDigits } from './lmsHelpers';

/**
 * Converts punctuation, ranges, and mathematical operators into smooth,
 * natural-sounding Bengali phrasing so Gemini TTS reads every on-screen
 * element clearly without awkward symbol skips.
 */
export function normalizeForBengaliSpeech(input: string): string {
  return input
    .replace(/[✓•]/g, ' ')
    .replace(/([০-৯0-9]+(?:ষ্ঠ|ম|য়|শ|র্থ|তম)?)\s*[–—-]\s*([০-৯0-9]+(?:ষ্ঠ|ম|য়|শ|র্থ|তম)?)/g, '$1 থেকে $2')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*=\s*/g, ' সমান ')
    .replace(/\s*×\s*/g, ' গুণ ')
    .replace(/\s*\+\s*/g, ' যোগ ')
    .replace(/\s*→\s*/g, ' থেকে ')
    .replace(/([ঀ-৿]+)\s*\/\s*([ঀ-৿]+)/g, '$1 অথবা $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function getVisualThemeLabelBn(theme: Lesson['visualTheme']): string {
  switch (theme) {
    case 'tpack-venn':
      return 'টিপ্যাক ভেন ডায়াগ্রাম: প্রযুক্তি, পেডাগজি ও বিষয়জ্ঞানের সমন্বয়';
    case 'digital-media':
      return 'ডিজিটাল প্রস্তুতি থেকে শ্রেণিকক্ষ প্রয়োগ প্রবাহ';
    case 'pedagogy-5e':
      return 'ফাইভ-ই শিখন চক্র: এনগেজ, এক্সপ্লোর, এক্সপ্লেইন, ইলাবোরেট ও ইভালুয়েট';
    case 'assessment-rubric':
      return 'চার স্তরের মূল্যায়ন রুব্রিক ম্যাট্রিক্স';
    case 'classroom-collab':
      return 'সক্রিয় শ্রেণিকক্ষের ফোর-সি দক্ষতা: ক্রিটিক্যাল থিংকিং, ক্রিয়েটিভিটি, কোলাবোরেশন ও কমিউনিকেশন';
    default:
      return 'গবেষণা ও উন্নয়ন চক্র: প্ল্যান, অ্যাক্ট, অবজার্ভ ও রিফ্লেক্ট';
  }
}

export function buildLessonExplainerScenes(
  lesson: Lesson,
  course?: Course
): ExplainerScene[] {
  const totalSec = Math.max(60, lesson.durationSec || 180);
  const chapters =
    lesson.chapters.length > 0
      ? lesson.chapters
      : [
          {
            timeSec: 0,
            title: lesson.title,
            caption: lesson.material.summary
          }
        ];

  const keyPoints = lesson.material.keyPoints ?? [];
  const checklist = lesson.material.actionChecklist ?? [];
  const activity = lesson.material.classroomActivity;
  const formula = lesson.material.formulaOrMetric;

  // Divide totalSec into 4 synchronized explainer scenes:
  // Scene 1: 0 -> ~18% (Hook & Course Context)
  // Scene 2: ~18% -> ~50% (Interactive Concept Diagram + All Chapters)
  // Scene 3: ~50% -> ~78% (All Key Takeaways & Formula Breakdown)
  // Scene 4: ~78% -> 100% (Classroom Blueprint & All Action Checklist Steps)
  const t1 = Math.max(18, Math.round(totalSec * 0.18));
  const t2 = Math.max(t1 + 24, Math.round(totalSec * 0.50));
  const t3 = Math.max(t2 + 24, Math.round(totalSec * 0.78));

  const ch0 = chapters[0];
  const ch1 = chapters[1] ?? chapters[0];
  const chLast = chapters[chapters.length - 1] ?? ch0;

  const courseTag = course
    ? `${course.categoryLabel} · ${course.title}`
    : `${lesson.number} · টিপ্যাক একাডেমি`;

  const chapterNarrationList = chapters.map(
    (ch, idx) =>
      `ধাপ ${toBengaliDigits(idx + 1)}: ${ch.title}। ${ch.caption}`
  );

  const scene3Points =
    keyPoints.length > 0
      ? keyPoints
      : chapters.map((ch) => `${ch.title} — ${ch.caption}`);

  const scene3PointsNarration = scene3Points
    .map((pt, idx) => `পয়েন্ট ${toBengaliDigits(idx + 1)}: ${pt}`)
    .join(' ');

  const scene4Checklist =
    checklist.length > 0
      ? checklist
      : ['পাঠ শেষে শিক্ষার্থীদের সাথে সংক্ষিপ্ত প্রতিফলন ও ফিডব্যাক গ্রহণ করুন'];

  const scene4ChecklistNarration = scene4Checklist
    .map((item, idx) => `করণীয় ${toBengaliDigits(idx + 1)}: ${item}`)
    .join('। ');

  const scene1RawNarration = [
    'দৃশ্য এক, সূচনা ও মূল ধারণা।',
    course ? `${course.categoryLabel}, কোর্স: ${course.title}।` : '',
    `${lesson.number}-এ স্বাগতম। আজকের পাঠের বিষয়: ${lesson.title}।`,
    `পাঠের শিরোনাম: ${lesson.material.title}। সময়কাল: ${lesson.durationLabel} এবং মাধ্যম: ${lesson.material.formatLabel}।`,
    `আজকের এক্সপ্লেইনার ভিডিওতে যা শিখবেন: ${lesson.material.summary}`
  ]
    .filter(Boolean)
    .join(' ');

  const scene2RawNarration = [
    'দৃশ্য দুই, ভিজ্যুয়াল মডেল ও প্রক্রিয়া।',
    `প্রদর্শিত মডেল: ${getVisualThemeLabelBn(lesson.visualTheme)}।`,
    'মূল ধারণা ও প্রক্রিয়া বিশ্লেষণ।',
    ...chapterNarrationList
  ].join(' ');

  const scene3Headline = formula
    ? formula.label
    : 'শিক্ষকের জন্য মূল শিক্ষণীয় ধাপসমূহ';

  const scene3RawNarration = [
    'দৃশ্য তিন, মূল কৌশল ও সূত্র বিশ্লেষণ।',
    `${chLast.title}।`,
    `${scene3Headline}।`,
    scene3PointsNarration,
    formula
      ? `মূল সূত্র, ${formula.label}: ${formula.expression}। সহজ কথায়: ${formula.note}।`
      : ''
  ]
    .filter(Boolean)
    .join(' ');

  const scene4RawNarration = [
    'দৃশ্য চার, শ্রেণিকক্ষ প্রয়োগ ও চেকলিস্ট।',
    'শ্রেণিকক্ষে সরাসরি প্রয়োগ পরিকল্পনা এবং বাস্তবায়ন ব্লুপ্রিন্ট।',
    `উপযোগী শ্রেণি: ${activity.gradeLevel}।`,
    `পিরিয়ড সময়কাল: ${activity.duration}।`,
    `প্রত্যাশিত শিখনফল: ${activity.objective}।`,
    `আজকের ক্লাস শেষে করণীয় চেকলিস্ট: ${scene4ChecklistNarration}।`
  ].join(' ');

  const scenes: ExplainerScene[] = [
    {
      id: `${lesson.id}-scene-1`,
      index: 0,
      startSec: 0,
      endSec: t1,
      sceneKind: 'hook-intro',
      badgeLabel: 'দৃশ্য ০১ · সূচনা ও মূল ধারণা',
      headline: lesson.title,
      subtitle: courseTag,
      narrationText: normalizeForBengaliSpeech(scene1RawNarration),
      visualPoints: [
        lesson.material.summary,
        `পাঠের শিরোনাম: ${lesson.material.title}`,
        `সময়কাল: ${lesson.durationLabel} · মাধ্যম: ${lesson.material.formatLabel}`
      ],
      classroomSnapshot: activity
    },
    {
      id: `${lesson.id}-scene-2`,
      index: 1,
      startSec: t1,
      endSec: t2,
      sceneKind: 'concept-diagram',
      badgeLabel: 'দৃশ্য ০২ · ভিজ্যুয়াল মডেল ও প্রক্রিয়া',
      headline: ch0.title,
      subtitle: ch1.title !== ch0.title ? ch1.title : 'তত্ত্ব ও শ্রেণিকক্ষ সংযোগ',
      narrationText: normalizeForBengaliSpeech(scene2RawNarration),
      visualPoints: chapters.map(
        (ch, idx) => `০${toBengaliDigits(idx + 1)}. ${ch.title}: ${ch.caption}`
      ),
      highlightMetric: formula
    },
    {
      id: `${lesson.id}-scene-3`,
      index: 2,
      startSec: t2,
      endSec: t3,
      sceneKind: 'key-breakdown',
      badgeLabel: 'দৃশ্য ০৩ · মূল কৌশল ও সূত্র বিশ্লেষণ',
      headline: scene3Headline,
      subtitle: chLast.title,
      narrationText: normalizeForBengaliSpeech(scene3RawNarration),
      visualPoints: scene3Points,
      highlightMetric: formula
    },
    {
      id: `${lesson.id}-scene-4`,
      index: 3,
      startSec: t3,
      endSec: totalSec,
      sceneKind: 'classroom-blueprint',
      badgeLabel: 'দৃশ্য ০৪ · শ্রেণিকক্ষ প্রয়োগ ও চেকলিস্ট',
      headline: 'শ্রেণিকক্ষে বাস্তবায়ন ব্লুপ্রিন্ট',
      subtitle: `${activity.gradeLevel} · ${activity.duration}`,
      narrationText: normalizeForBengaliSpeech(scene4RawNarration),
      visualPoints: scene4Checklist,
      classroomSnapshot: activity
    }
  ];

  return scenes;
}

export function findActiveExplainerScene(
  scenes: ExplainerScene[],
  currentTime: number
): ExplainerScene {
  for (let i = scenes.length - 1; i >= 0; i--) {
    if (currentTime >= scenes[i].startSec) {
      return scenes[i];
    }
  }
  return scenes[0];
}
