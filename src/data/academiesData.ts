import { AcademyId, CourseCategory } from '../types/lms';
import tpackImg from '../assets/images/bd_tpack_teacher_1794726527783.jpg';
import pedagogyImg from '../assets/images/bd_pedagogy_teacher_1794726528448.jpg';
import researchImg from '../assets/images/bd_research_teachers_1794726528020.jpg';
import classroomImg from '../assets/images/course_classroom_management_1795629447505.jpg';
import childPsychImg from '../assets/images/course_child_psychology_1795629467263.jpg';
import leadershipImg from '../assets/images/course_education_leadership_1795629447988.jpg';

export interface AcademyMeta {
  id: AcademyId;
  code: string;
  numberBn: string;
  titleEn: string;
  titleBn: string;
  shortLabel: string;
  categoryLabel: string;
  focusEn: string;
  focusBn: string;
  descriptionBn: string;
  accentSummary: string;
  defaultImage: string;
}

export const ACADEMIES: AcademyMeta[] = [
  {
    id: 'teaching-excellence',
    code: 'Academy 01',
    numberBn: 'একাডেমি ০১',
    titleEn: 'Teaching Excellence Academy',
    titleBn: 'টিচিং এক্সিলেন্স একাডেমি',
    shortLabel: '০১ · Teaching Excellence',
    categoryLabel: 'Academy 01 · Teaching Excellence',
    focusEn:
      'Pedagogy · PBL · Assessment · Differentiated Instruction · Classroom Practice',
    focusBn:
      'পেডাগজি, PBL/PrBL, মূল্যায়ন ও রুব্রিক, ডিফারেন্সিয়েটেড নির্দেশনা, CBE ও শ্রেণিকক্ষ অনুশীলন',
    descriptionBn:
      '৫ই পাঠদান, প্রকল্প ও সমস্যাভিত্তিক শিখন (PBL/PrBL), গঠনমূলক ও যোগ্যতাভিত্তিক মূল্যায়ন, ডিফারেন্সিয়েটেড নির্দেশনা, শ্রেণিকক্ষ শৃঙ্খলা ও বিষয়ভিত্তিক আধুনিক শিক্ষণ কৌশল।',
    accentSummary: 'Pedagogy, PBL, Assessment & Classroom Practice',
    defaultImage: pedagogyImg
  },
  {
    id: 'digital-ai-educator',
    code: 'Academy 02',
    numberBn: 'একাডেমি ০২',
    titleEn: 'Digital & AI Educator Academy',
    titleBn: 'ডিজিটাল ও এআই এডুকেটর একাডেমি',
    shortLabel: '০২ · Digital & AI',
    categoryLabel: 'Academy 02 · Digital & AI Educator',
    focusEn:
      'AI · TPACK · Digital Content Creation · STEM · Gamification · Cyber Safety',
    focusBn:
      'TPACK, ICT ও ব্লেন্ডেড লার্নিং, AI ও এথিক্স, ডিজিটাল কনটেন্ট, STEM/STEAM, গেমিফিকেশন ও সাইবার নিরাপত্তা',
    descriptionBn:
      'TPACK ফ্রেমওয়ার্ক, স্মার্ট ICT, এআই পাঠ পরিকল্পনা ও একাডেমিক সততা, ডিজিটাল কনটেন্ট তৈরি, STEM/STEAM, গেমিফিকেশন, লার্নিং অ্যানালিটিক্স এবং সাইবার নিরাপত্তা।',
    accentSummary: 'AI, TPACK, Digital Content, STEM & Cyber Safety',
    defaultImage: tpackImg
  },
  {
    id: 'child-development-wellbeing',
    code: 'Academy 03',
    numberBn: 'একাডেমি ০৩',
    titleEn: 'Child Development & Wellbeing Academy',
    titleBn: 'চাইল্ড ডেভেলপমেন্ট ও ওয়েলবিয়িং একাডেমি',
    shortLabel: '০৩ · Child & Wellbeing',
    categoryLabel: 'Academy 03 · Child Development & Wellbeing',
    focusEn:
      'Psychology · SEL · Neuroeducation · Child Safeguarding · Inclusive Education',
    focusBn:
      'শিশু মনোবিজ্ঞান, আবেগীয় ও সামাজিক শিখন (SEL), নিউরোএডুকেশন, শিশু সুরক্ষা, অন্তর্ভুক্তিমূলক শিক্ষা ও শিষ্টাচার',
    descriptionBn:
      'শিশু-কিশোর মনোবিজ্ঞান, Social Emotional Learning (SEL), মস্তিষ্কভিত্তিক শিখন (Neuroeducation), শিশু সুরক্ষা নীতি, UDL অন্তর্ভুক্তিমূলক শ্রেণিকক্ষ ও মানবিক শিষ্টাচার।',
    accentSummary: 'Psychology, SEL, Neuroeducation & Safeguarding',
    defaultImage: childPsychImg
  },
  {
    id: 'professional-growth',
    code: 'Academy 04',
    numberBn: 'একাডেমি ০৪',
    titleEn: 'Professional Growth Academy',
    titleBn: 'প্রফেশনাল গ্রোথ একাডেমি',
    shortLabel: '০৪ · Professional Growth',
    categoryLabel: 'Academy 04 · Professional Growth',
    focusEn:
      'Communication · Mentoring · Research · Teacher Wellbeing · 21st Century Skills',
    focusBn:
      'যোগাযোগ ও একাডেমিক ভাষা, ইনস্ট্রাকশনাল কোচিং ও মেন্টরিং, অ্যাকশন রিসার্চ, শিক্ষক সুস্থতা ও 4Cs দক্ষতা',
    descriptionBn:
      'শিক্ষক-অভিভাবক যোগাযোগ ও পেশাদার ভাষা দক্ষতা, পিয়ার কোচিং ও PLC মেন্টরিং, অ্যাকশন রিসার্চ ও উদ্ভাবন, ২১ শতকের 4Cs এবং শিক্ষকের মানসিক সুস্থতা ও রেজিলিয়েন্স।',
    accentSummary: 'Communication, Mentoring, Research & Wellbeing',
    defaultImage: researchImg
  },
  {
    id: 'educational-leadership',
    code: 'Academy 05',
    numberBn: 'একাডেমি ০৫',
    titleEn: 'Educational Leadership Academy',
    titleBn: 'এডুকেশনাল লিডারশীপ একাডেমি',
    shortLabel: '০৫ · Leadership',
    categoryLabel: 'Academy 05 · Educational Leadership',
    focusEn:
      'School Leadership · Instructional Supervision · Strategic Planning · Quality Assurance · Change Management',
    focusBn:
      'স্কুল লিডারশীপ, ইনস্ট্রাকশনাল সুপারভিশন, কৌশলগত পরিকল্পনা ও কারিকুলাম, কোয়ালিটি অ্যাসিউরেন্স ও চেঞ্জ ম্যানেজমেন্ট',
    descriptionBn:
      'রূপান্তরমূলক বিদ্যালয় নেতৃত্ব, ক্লিনিক্যাল ইনস্ট্রাকশনাল সুপারভিশন, কৌশলগত বিদ্যালয় উন্নয়ন ও কারিকুলাম পরিকল্পনা, একাডেমিক কোয়ালিটি অ্যাসিউরেন্স ও পরিবর্তন ব্যবস্থাপনা।',
    accentSummary: 'School Leadership, Supervision, Planning & QA',
    defaultImage: leadershipImg
  }
];

export const ACADEMY_BY_ID: Record<AcademyId, AcademyMeta> = ACADEMIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AcademyId, AcademyMeta>
);

export const ACADEMY_FALLBACK_IMAGE: Record<AcademyId, string> = {
  'teaching-excellence': classroomImg,
  'digital-ai-educator': tpackImg,
  'child-development-wellbeing': childPsychImg,
  'professional-growth': researchImg,
  'educational-leadership': leadershipImg
};

const LEGACY_CATEGORY_MAP: Record<string, AcademyId> = {
  'teaching-excellence': 'teaching-excellence',
  'digital-ai-educator': 'digital-ai-educator',
  'child-development-wellbeing': 'child-development-wellbeing',
  'professional-growth': 'professional-growth',
  'educational-leadership': 'educational-leadership',
  'pedagogy-eval': 'teaching-excellence',
  'tpack-tech': 'digital-ai-educator',
  'research-leadership': 'educational-leadership'
};

export function normalizeCourseCategory(
  raw: unknown,
  fallback: AcademyId = 'teaching-excellence'
): AcademyId {
  if (typeof raw === 'string' && raw in LEGACY_CATEGORY_MAP) {
    return LEGACY_CATEGORY_MAP[raw];
  }
  return fallback;
}

export function getAcademyMeta(category: CourseCategory): AcademyMeta | null {
  if (category === 'all') return null;
  return ACADEMY_BY_ID[category] ?? null;
}

export function getAcademyLabel(category: AcademyId): string {
  return ACADEMY_BY_ID[category]?.categoryLabel ?? 'Academy 01 · Teaching Excellence';
}
