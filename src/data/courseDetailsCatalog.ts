import { AcademyId, Course, CourseDetailedSpec } from '../types/lms';
import { getAcademyMeta } from './academiesData';
import { toBengaliDigits } from '../utils/lmsHelpers';

interface CustomSpecOverride {
  targetAudience: string;
  prerequisites: string;
  learningOutcomes: string[];
  coreFrameworks: string[];
  practicalDeliverables: string[];
  classroomCaseStudy: {
    title: string;
    scenario: string;
    solutionImpact: string;
  };
  referenceResources: { title: string; kind: string }[];
}

const COURSE_DETAIL_OVERRIDES: Record<string, CustomSpecOverride> = {
  'tpack-digital-teaching': {
    targetAudience: 'প্রাথমিক, মাধ্যমিক ও উচ্চ মাধ্যমিক পর্যায়ের সকল বিষয়ের শিক্ষক এবং আইসিটি সমন্বয়ক',
    prerequisites: 'বেসিক কম্পিউটার বা স্মার্টফোন পরিচালনা এবং শ্রেণিকক্ষ পাঠদান অভিজ্ঞতা',
    learningOutcomes: [
      'পাঠের শিখনফল অনুযায়ী Content (CK), Pedagogy (PK) ও Technology (TK)-এর ভারসাম্যপূর্ণ TPACK ম্যাট্রিক্স তৈরি করা।',
      'Mayer-এর কগনিটিভ লোড নীতি অনুসরণ করে ৬×৬ পরিচ্ছন্ন মাল্টিমিডিয়া স্লাইড ও ৪–৬ মিনিটের মাইক্রো-ভিডিও নকশা করা।',
      'লো-ব্যান্ডউইথ ও অফলাইন বিকল্পসহ হাইব্রিড/ব্লেন্ডেড এলএমএস মডিউল পরিচালনা করা।',
      'SAMR মডেলের Substitution থেকে Redefinition স্তরে শ্রেণিকক্ষ কার্যক্রম উন্নীত করা।'
    ],
    coreFrameworks: [
      'Mishra & Koehler TPACK Model',
      'SAMR Tech Integration Ladder',
      'Mayer’s Cognitive Theory of Multimedia Learning',
      'Blended LMS Weekly Architecture'
    ],
    practicalDeliverables: [
      '১টি সম্পূর্ণ TPACK লেসন ম্যাপিং কার্ড ও অফলাইন ব্যাকআপ প্যাক',
      '১০–১২ স্লাইডের পরিচ্ছন্ন ভিজ্যুয়াল ডেমো ডেক',
      '৪ মিনিটের ফ্লিপড-ক্লাস মাইক্রো-স্ক্রিনকাস্ট স্ক্রিপ্ট'
    ],
    classroomCaseStudy: {
      title: 'গ্রামীণ মাধ্যমিক বিদ্যালয়ে লো-নেটওয়ার্কে বিজ্ঞান TPACK প্রয়োগ',
      scenario: '৯ম শ্রেণির আলোর প্রতিসরণ অধ্যায়ে ল্যাব সরঞ্জামের অভাবে শিক্ষার্থীরা ধারণাটি মুখস্থ করছিল এবং অনলাইন সিমুলেশনও লোড হচ্ছিল না।',
      solutionImpact: 'শিক্ষক অফলাইন HTML5 সিমুলেশন ও ৬×৬ ভিজ্যুয়াল স্লাইড একসাথে ব্যবহার করে ৫ই পাঠে যুক্ত করলে ধারণাগত কুইজে গড় নম্বর ৫৪% থেকে ৮৩%-এ উন্নীত হয়।'
    },
    referenceResources: [
      { title: 'Mishra & Koehler (2006) — TPACK Framework Guide', kind: 'গবেষণা প্রবন্ধ' },
      { title: 'PhET Offline Simulations & H5P Interactive Toolkit', kind: 'ডিজিটাল টুলকিট' },
      { title: 'Mayer’s 12 Principles of Multimedia Design', kind: 'ডিজাইন গাইড' }
    ]
  },
  'modern-pedagogy-assessment': {
    targetAudience: 'সব বিষয়ের শ্রেণিশিক্ষক, মাস্টার ট্রেইনার ও বিষয়-ভিত্তিক কো-অর্ডিনেটর',
    prerequisites: 'পাঠ পরিকল্পনা ও শ্রেণিকক্ষে মৌলিক মূল্যায়ন পরিচালনার ধারণা',
    learningOutcomes: [
      '5E শিখন চক্র (Engage, Explore, Explain, Elaborate, Evaluate) অনুসরণ করে অংশগ্রহণমূলক পাঠ পরিচালনা।',
      'ব্লুমস ট্যাক্সোনমির উচ্চতর চিন্তন স্তর (Analyze, Evaluate, Create) অনুযায়ী প্রশ্ন ও কাজ প্রণয়ন।',
      'নিরপেক্ষ ও স্বচ্ছ ৪-স্তরের অ্যানালিটিক মূল্যায়ন রুব্রিক তৈরি ও শিক্ষার্থীর কাছে স্পষ্ট করা।',
      '২-মিনিটের Exit Ticket ও ফরমেটিভ ডেটা দেখে পরবর্তী পাঠ দ্রুত সমন্বয় করা।'
    ],
    coreFrameworks: [
      'BSCS 5E Instructional Model',
      'Revised Bloom’s Taxonomy',
      '4-Level Analytic Rubric Design',
      'Black & Wiliam Formative Feedback Loop'
    ],
    practicalDeliverables: [
      '৪৫ মিনিটের সম্পূর্ণ 5E সক্রিয় পাঠ পরিকল্পনা',
      '৪-ক্রাইটেরিয়া × ৪-স্তরের প্রিন্টেবল মূল্যায়ন রুব্রিক',
      '৫টি দ্রুত Formative Check ও Exit Ticket ব্যাংক'
    ],
    classroomCaseStudy: {
      title: '৭ম শ্রেণির গণিত ও বাংলা ক্লাসে এক্সিট টিকিট ও রুব্রিক প্রবর্তন',
      scenario: 'শুধু চূড়ান্ত পরীক্ষার নম্বরের ওপর নির্ভর করায় মাঝারি ও দুর্বল শিক্ষার্থীদের শিখন ঘাটতি পরীক্ষার আগে ধরা পড়ত না।',
      solutionImpact: 'প্রতি ক্লাসের শেষ ৩ মিনিটে Exit Ticket ও ৪-স্তরের রুব্রিক চালু করায় শিক্ষকের রিমিডিয়াল সাপোর্ট সময়মতো দেওয়া সম্ভব হয় এবং ফেলের হার অর্ধেকে নেমে আসে।'
    },
    referenceResources: [
      { title: 'Bybee’s 5E Instructional Model Handbook', kind: 'পেডাগজি ম্যানুয়াল' },
      { title: 'Wiggins & McTighe — Formative Assessment & Rubrics', kind: 'রেফারেন্স গাইড' },
      { title: 'John Hattie Visible Learning Feedback Effects', kind: 'মেটা-গবেষণা' }
    ]
  },
  'research-leadership-communication': {
    targetAudience: 'সিনিয়র শিক্ষক, বিভাগীয় প্রধান, PLC মেন্টর ও শিক্ষা গবেষক',
    prerequisites: 'অন্তত ১ বছরের শ্রেণিকক্ষ শিক্ষণ অভিজ্ঞতা',
    learningOutcomes: [
      'শ্রেণিকক্ষের বাস্তব সমস্যা থেকে SMART Action Research প্রশ্ন গঠন ও ৪-ধাপের চক্র পরিচালনা।',
      'সহজ গুণগত ও পরিমাণগত তথ্য (Triangulation) বিশ্লেষণ করে প্রমাণ-ভিত্তিক সিদ্ধান্ত নেওয়া।',
      'প্রতিষ্ঠানে Professional Learning Community (PLC) ও Lesson Study সেশন পরিচালনা করা।',
      'শিক্ষক, শিক্ষার্থী ও অভিভাবকদের সাথে আস্থাপূর্ণ অহিংস পেশাদার যোগাযোগ প্রতিষ্ঠা।'
    ],
    coreFrameworks: [
      'Kemmis & McTaggart Action Research Spiral',
      'Data Triangulation Framework',
      'DuFour PLC Model & Japanese Lesson Study',
      'Nonviolent & Restorative School Communication'
    ],
    practicalDeliverables: [
      '২-পাতার ক্লাসরুম অ্যাকশন রিসার্চ প্রস্তাবনা ও ডেটা লগ',
      'মাসিক PLC পিয়ার-অবজারভেশন এজেন্ডা ও ফর্ম',
      'পজিটিভ প্যারেন্ট-টিচার কনফারেন্স স্ক্রিপ্ট'
    ],
    classroomCaseStudy: {
      title: 'রিডিং ফ্লুয়েন্সি বাড়াতে ৬ সপ্তাহের অ্যাকশন রিসার্চ',
      scenario: '৫ম শ্রেণির ৩৫% শিক্ষার্থী বাংলা অনুচ্ছেদ পড়ে মূলভাব লিখতে পারছিল না।',
      solutionImpact: 'শিক্ষক পিয়ার-রিডিং ও ভিজ্যুয়াল স্টোরি ম্যাপ নিয়ে ৬ সপ্তাহের অ্যাকশন রিসার্চ চালিয়ে রিডিং কম্প্রিহেনশন স্কোর ৩৮% থেকে ৭৬%-এ উন্নীত করেন।'
    },
    referenceResources: [
      { title: 'Kemmis & McTaggart — Participatory Action Research', kind: 'গবেষণা নির্দেশিকা' },
      { title: 'Lesson Study Step-by-Step Fieldbook', kind: 'PLC টুলকিট' },
      { title: 'Epstein School-Family Partnership Model', kind: 'যোগাযোগ গাইড' }
    ]
  },
  'classroom-management-modern': {
    targetAudience: 'বড় শ্রেণিকক্ষ পরিচালনাকারী সকল শিক্ষক, শ্রেণিশিক্ষক ও নবীন শিক্ষক',
    prerequisites: 'কোনো পূর্বশর্ত নেই; সব পর্যায়ের শিক্ষকের জন্য সরাসরি ব্যবহারযোগ্য',
    learningOutcomes: [
      'শাস্তিহীন PBIS কাঠামোয় ৫:১ ইতিবাচক প্রশংসা-সংশোধন অনুপাত প্রয়োগ।',
      'অ-মৌখিক সিগন্যাল ও ভিজ্যুয়াল টাইমার ব্যবহার করে ট্রানজিশনের সময় ২ মিনিট থেকে ৩০ সেকেন্ডে নামানো।',
      'আবেগগত উত্তেজনা প্রশমনে Co-regulation ও রেস্টোরেটিভ কনভারসেশন পরিচালনা।',
      'সুস্থ শ্রেণিকক্ষ জোন ও প্রথম সপ্তাহের স্থায়ী রুটিন পোস্টার প্রতিষ্ঠা।'
    ],
    coreFrameworks: [
      'PBIS Tier 1–3 Framework',
      '5:1 Positive Interaction Ratio',
      '30-Second Micro-Transition Protocol',
      'Restorative Justice Circle & Co-regulation'
    ],
    practicalDeliverables: [
      'শ্রেণিকক্ষ রুটিন ও ভিজ্যুয়াল ট্রাফিক-ফ্লো লেআউট',
      '৩০-সেকেন্ড অ্যাটেনশন সিগন্যাল ও ম্যাটেরিয়াল-ক্যাপ্টেন সিস্টেম',
      'রেস্টোরেটিভ ডায়ালগ কার্ড (৫টি প্রশ্ন)'
    ],
    classroomCaseStudy: {
      title: '৬৫ জন শিক্ষার্থীর ক্লাসে কোলাহল কমিয়ে সক্রিয় শৃঙ্খলা প্রতিষ্ঠা',
      scenario: 'প্রতিদিন দলীয় কাজ শুরু করতেই ৮–১০ মিনিট সময় নষ্ট হতো এবং গলা উঁচু করতে হতো।',
      solutionImpact: 'নীরব হাত-উত্তোলন সংকেত, ম্যাটেরিয়াল ক্যাপ্টেন ও ৫:১ প্রশংসা রুটিন চালুর ২ সপ্তাহ পর প্রতি ক্লাসে ৭ মিনিট বাড়তি শিক্ষণ সময় পাওয়া যায়।'
    },
    referenceResources: [
      { title: 'PBIS Classroom Tier-1 Practice Briefs', kind: 'আচরণ ব্যবস্থাপনা গাইড' },
      { title: 'Restorative Practices in Schools Handbook', kind: 'ডায়ালগ ফ্রেমওয়ার্ক' }
    ]
  },
  'education-leadership-modern': {
    targetAudience: 'প্রধান শিক্ষক, সহকারী প্রধান, একাডেমিক ডিন ও ভবিষ্যৎ শিক্ষা নেতা',
    prerequisites: 'শ্রেণিকক্ষ শিক্ষণ বা একাডেমিক সমন্বয়ের অভিজ্ঞতা',
    learningOutcomes: [
      'প্রশাসনিক বনাম রূপান্তরমূলক (Transformational) ও ডিস্ট্রিবিউটেড নেতৃত্বের বাস্তব প্রয়োগ।',
      'SWOT ও School Improvement Plan (SIP) প্রণয়ন করে একাডেমিক KPI নির্ধারণ।',
      'শিক্ষকদের মানসিক নিরাপত্তা (Psychological Safety) ও ডেভেলপমেন্টাল সুপারভিশন নিশ্চিত করা।'
    ],
    coreFrameworks: [
      'Transformational & Instructional Leadership',
      'Distributed Leadership Matrix',
      'ABC Early Warning & SIP Model',
      'Psychological Safety in Faculty Teams'
    ],
    practicalDeliverables: [
      'বিদ্যালয়ভিত্তিক ১-বছরের School Improvement Plan (SIP)',
      'ফ্যাকাল্টি মেন্টরশিপ ও দায়িত্ব-বণ্টন চার্ট'
    ],
    classroomCaseStudy: {
      title: 'ডেটা ও ডিস্ট্রিবিউটেড লিডারশীপের মাধ্যমে শিক্ষকের সক্রিয় অংশগ্রহণ বৃদ্ধি',
      scenario: 'সব সিদ্ধান্ত একা প্রধান শিক্ষকের হাতে থাকায় বিষয়-শিক্ষকদের মধ্যে উদ্ভাবনী উদ্যোগের ঘাটতি ছিল।',
      solutionImpact: '৪ জন বিভাগীয় শিক্ষক লিড তৈরি করে মাসিক ডেটা-মিটিং ও শেয়ার্ড ভিশন চালুর ৬ মাসে প্রতিষ্ঠানের উপস্থিতি ও পাঠদান মানদণ্ড উল্লেখযোগ্যভাবে বাড়ে।'
    },
    referenceResources: [
      { title: 'Viviane Robinson — Student-Centered Leadership', kind: 'লিডারশীপ গ্রন্থ' },
      { title: 'Michael Fullan — Leading in a Culture of Change', kind: 'পরিবর্তন তত্ত্ব' }
    ]
  },
  'ict-in-education-modern': {
    targetAudience: 'সকল বিষয়ের শিক্ষক ও স্কুলের ডিজিটাল ল্যাব/মাল্টিমিডিয়া ক্লাসরুম সমন্বয়ক',
    prerequisites: 'স্মার্টফোন বা ল্যাপটপে ইন্টারনেট ও ব্রাউজার ব্যবহারের সাধারণ জ্ঞান',
    learningOutcomes: [
      'একটি মাত্র স্মার্টফোন/ল্যাপটপ ও প্রজেক্টর দিয়ে ইন্টারঅ্যাক্টিভ শ্রেণিকক্ষ পরিচালনা।',
      'H5P, Padlet, Mentimeter ও অফলাইন HTML5 ল্যাব সিমুলেশন তৈরি ও ব্যবহার।',
      'ডিজিটাল অ্যাক্সেসিবিলিটি ও ক্লাউড ফাইল শেয়ারিং নিরাপত্তা মেনে পাঠ উপকরণ বিতরণ।'
    ],
    coreFrameworks: [
      'Single-Device Smart Classroom Model',
      'Interactive H5P & Live Polling Pedagogy',
      'Offline-First EdTech Resilience',
      'SAMR Enhancement-to-Transformation'
    ],
    practicalDeliverables: [
      'অফলাইন-সক্ষম ইন্টারঅ্যাক্টিভ প্রেজেন্টেশন ও কুইজ প্যাক',
      'QR-কোডভিত্তিক ডিজিটাল ওয়ার্কশিট ফোল্ডার'
    ],
    classroomCaseStudy: {
      title: 'একটি মাত্র ট্যাবলেট দিয়ে ৭০ শিক্ষার্থীর রিয়েল-টাইম ফরমেটিভ কুইজ',
      scenario: 'শিক্ষার্থীদের কাছে ডিভাইস না থাকায় ডিজিটাল কুইজ নেওয়া সম্ভব হচ্ছিল না।',
      solutionImpact: 'শিক্ষক পেপার-কার্ড (Plickers স্টাইল) স্ক্যান করে ৩০ সেকেন্ডে পুরো শ্রেণির ফলাফল বিশ্লেষণ করেন।'
    },
    referenceResources: [
      { title: 'UNESCO ICT Competency Framework for Teachers', kind: 'আন্তর্জাতিক মানদণ্ড' },
      { title: 'H5P & PhET Open Educational Resources', kind: 'টুলকিট' }
    ]
  },
  'ai-in-education-modern': {
    targetAudience: 'আধুনিক পাঠ পরিকল্পনা, ডিফারেন্সিয়েটেড ওয়ার্কশিট ও অ্যাসেসমেন্টে এআই ব্যবহারে আগ্রহী শিক্ষক',
    prerequisites: 'বেসিক ডিজিটাল লিটারেসি ও পাঠ পরিকল্পনার অভিজ্ঞতা',
    learningOutcomes: [
      'PARTS / CRISPE কাঠামোয় নিখুঁত বাংলা ও ইংরেজি প্রম্পট লিখে ৩ মিনিটে বহুমুখী লেসন প্ল্যান ও রুব্রিক তৈরি।',
      'দুর্বল ও মেধাবী শিক্ষার্থীর জন্য আলাদা স্তরের ডিফারেন্সিয়েটেড ওয়ার্কশিট ও উদাহরণ তৈরি।',
      'AI Hallucination যাচাই, শিক্ষার্থীর তথ্য গোপনীয়তা (Privacy) ও নৈতিক AI ব্যবহার নীতিমালা নিশ্চিত করা।'
    ],
    coreFrameworks: [
      'PARTS / CRISPE Teacher Prompting Model',
      'Human-in-the-Loop AI Verification',
      '3-Tier Differentiated AI Worksheet Design',
      'UNESCO AI Ethics & Data Privacy Guardrails'
    ],
    practicalDeliverables: [
      '১০টি পরীক্ষিত শিক্ষক প্রম্পট লাইব্রেরি কার্ড',
      'AI-সহায়তায় তৈরি ও শিক্ষক-যাচাইকৃত ৩-স্তরের ওয়ার্কশিট'
    ],
    classroomCaseStudy: {
      title: '৩-স্তরের রিডিং ওয়ার্কশিট তৈরিতে শিক্ষকের সময় ৮০% সাশ্রয়',
      scenario: 'একই শ্রেণিতে ভিন্ন পড়ার দক্ষতার শিক্ষার্থীদের জন্য আলাদা অনুশীলনী তৈরি করতে শিক্ষকের ৪ ঘণ্টা সময় লাগত।',
      solutionImpact: 'কাঠামোবদ্ধ প্রম্পট ও ফ্যাক্ট-চেক প্রোটোকল ব্যবহার করে ২৫ মিনিটে ৩ স্তরের মানসম্মত ওয়ার্কশিট তৈরি ও প্রয়োগ করা সম্ভব হয়েছে।'
    },
    referenceResources: [
      { title: 'UNESCO Guidance for Generative AI in Education', kind: 'নীতিমালা' },
      { title: 'Teacher Prompt Engineering Field Guide', kind: 'ব্যবহারিক গাইড' }
    ]
  },
  'inclusive-education-udl': {
    targetAudience: 'সকল শ্রেণিশিক্ষক, স্পেশাল এডুকেটর ও স্কুল কাউন্সেলর',
    prerequisites: 'শ্রেণিকক্ষে বৈচিত্র্যময় শিক্ষার্থীদের সাথে কাজের আগ্রহ',
    learningOutcomes: [
      'Universal Design for Learning (UDL)-এর ৩টি নীতি (Representation, Engagement, Action/Expression) শ্রেণিকক্ষে প্রয়োগ।',
      'ডিসলেক্সিয়া, ADHD, শ্রবণ/দৃষ্টি বা ধীরগতির শিক্ষার্থীর জন্য সহজ Accommodation ও IEP লক্ষ্য নির্ধারণ।',
      'বৈষম্যহীন, সহমর্মিতামূলক ও অ্যাক্সেসযোগ্য শ্রেণিকক্ষ পরিবেশ নিশ্চিত করা।'
    ],
    coreFrameworks: [
      'CAST Universal Design for Learning (UDL 3.0)',
      'Individualized Education Plan (IEP) Micro-Goals',
      'Multi-Sensory Teaching (VAKT)',
      'Social Model of Disability & Inclusion'
    ],
    practicalDeliverables: [
      '১টি UDL পাঠ অভিযোজন চেকলিস্ট (সকল শিক্ষার্থীর জন্য ৩ বিকল্প)',
      'শিক্ষার্থী-কেন্দ্রিক সাপোর্ট প্রোফাইল ও স্ক্যাফোল্ড কার্ড'
    ],
    classroomCaseStudy: {
      title: 'অডিও-ভিজ্যুয়াল ও স্পর্শকাতর উপকরণে পড়ার ভীতি দূর',
      scenario: 'একজন শিক্ষার্থী বর্ণ চিনতে অসুবিধা বোধ করায় মৌখিক ও লিখিত পরীক্ষায় চুপ থাকত।',
      solutionImpact: 'UDL পদ্ধতিতে ছবি, অডিও কার্ড ও দলীয় প্রদর্শনের বিকল্প দেওয়ায় শিক্ষার্থীটি সক্রিয়ভাবে উত্তর দেওয়া শুরু করে।'
    },
    referenceResources: [
      { title: 'CAST UDL Guidelines 3.0', kind: 'ফ্রেমওয়ার্ক' },
      { title: 'Inclusive Classroom Accommodation Matrix', kind: 'চেকলিস্ট' }
    ]
  },
  'manners-etiquettes-educators': {
    targetAudience: 'সকল পর্যায়ের শিক্ষক, নৈতিক শিক্ষা সমন্বয়ক ও ছাত্র-উপদেষ্টা',
    prerequisites: 'কোনো পূর্বশর্ত নেই',
    learningOutcomes: [
      'কথায় নয়, আচরণে আদব, ধৈর্য ও সম্মানজনক কথোপকথনের রোল-মডেল হয়ে ওঠা।',
      'শিক্ষার্থীদের মধ্যে ডিজিটাল নেটিকেট (Netiquette), পিয়ার রেসপেক্ট ও সহানুভূতিশীল আচরণ গড়ে তোলা।',
      'লজ্জাবোধ বা জনসমক্ষে অপমান না করে সম্মানজনক আচরণ সংশোধন (Private Correction) করা।'
    ],
    coreFrameworks: [
      'Modeling & Social Learning Etiquette',
      'Praise in Public, Correct in Private Rule',
      'Classroom Courtesy & Digital Netiquette',
      'Respectful Teacher-Student-Parent Dialogue'
    ],
    practicalDeliverables: [
      'শ্রেণিকক্ষ ও অনলাইন আচরণ সনদ (Class Etiquette Charter)',
      'সম্মানজনক ভাষা ও ফিডব্যাক বিকল্প চার্ট'
    ],
    classroomCaseStudy: {
      title: '“গ্র্যাটিটিউড ও শিষ্টাচার শুক্রবার” রুটিনের প্রভাব',
      scenario: 'শিক্ষার্থীদের মধ্যে একে অপরকে কটাক্ষ করা ও কথায় বাধা দেওয়ার প্রবণতা ছিল।',
      solutionImpact: 'প্রতি সপ্তাহে ১০ মিনিটের সক্রিয় শোনা (Active Listening) ও ধন্যবাদ বিনিময় অনুশীলনে শ্রেণিকক্ষের পারস্পরিক সৌহার্দ্য দৃশ্যমানভাবে বাড়ে।'
    },
    referenceResources: [
      { title: 'Educator Professional Conduct & Etiquette Guide', kind: 'ম্যানুয়াল' },
      { title: 'Digital Netiquette Curriculum Pack', kind: 'কার্যক্রম গাইড' }
    ]
  },
  'child-psychology-learning': {
    targetAudience: 'প্রাক-প্রাথমিক থেকে উচ্চ মাধ্যমিক পর্যায়ের শিক্ষক ও প্যারেন্টিং কো-অর্ডিনেটর',
    prerequisites: 'শিশু ও কিশোর শিক্ষার্থীদের মনস্তাত্ত্বিক চাহিদা বোঝার আগ্রহ',
    learningOutcomes: [
      'Piaget-এর কগনিটিভ স্তর ও Vygotsky-এর Zone of Proximal Development (ZPD) অনুযায়ী পাঠের কঠিনত্ব ও সহায়তা (Scaffolding) নির্ধারণ।',
      'শিশু-কিশোরদের আবেগীয় অস্থিরতা, পিয়ার-চাপ ও মনোযোগের সীমা অনুযায়ী মস্তিষ্ক-বান্ধব শিক্ষণ সাজানো।',
      'অভ্যন্তরীণ প্রেষণা (Autonomy, Mastery, Purpose) বাড়িয়ে পরীক্ষার ভয় কমানো।'
    ],
    coreFrameworks: [
      'Piaget Cognitive Stages & Vygotsky ZPD',
      'Erikson Psychosocial Stages in School',
      'Self-Determination Theory (Intrinsic Motivation)',
      'Emotional Co-regulation & Trauma-Informed Lens'
    ],
    practicalDeliverables: [
      'বয়সভিত্তিক Scaffolding ও মনোযোগ-সময় (Attention Span) চার্ট',
      'শিক্ষার্থীর আচরণের পেছনের আবেগীয় চাহিদা শনাক্তকরণ চেকলিস্ট'
    ],
    classroomCaseStudy: {
      title: 'ZPD স্ক্যাফোল্ডিংয়ের মাধ্যমে গণিত ভীতি জয়',
      scenario: '৬ষ্ঠ শ্রেণির একদল শিক্ষার্থী অঙ্ক করতে বসলেই খাতা বন্ধ করে বসে থাকত।',
      solutionImpact: 'শিক্ষক কাজটিকে ৩টি ছোট ধাপে (Worked Example → Guided Pair → Solo) ভাগ করে দিলে ৯০% শিক্ষার্থী আত্মবিশ্বাসের সাথে অনুশীলন সম্পন্ন করে।'
    },
    referenceResources: [
      { title: 'Vygotsky — Mind in Society (ZPD & Scaffolding)', kind: 'মনোবিজ্ঞান ভিত্তি' },
      { title: 'Deci & Ryan — Self-Determination in Classroom', kind: 'গবেষণা' }
    ]
  },
  'curriculum-expert-design': {
    targetAudience: 'কারিকুলাম ডেভেলপার, বিষয় সমন্বয়ক, প্রধান শিক্ষক ও একাডেমিক সুপারভাইজার',
    prerequisites: 'পাঠ্যক্রম ও মূল্যায়ন প্রক্রিয়ার বাস্তব অভিজ্ঞতা',
    learningOutcomes: [
      'Wiggins & McTighe-এর Backward Design (UbD) মডেলে শিখনফল → মূল্যায়ন → পাঠ কার্যক্রম নকশা করা।',
      'John Biggs-এর Constructive Alignment নিশ্চিত করে শিখনফল, ক্লাস অনুশীলন ও প্রশ্নপত্রের সমন্বয়।',
      'স্পাইরাল কারিকুলাম ম্যাপিংয়ের মাধ্যমে শ্রেণি-থেকে-শ্রেণি দক্ষতার ধারাবাহিকতা তৈরি।'
    ],
    coreFrameworks: [
      'Understanding by Design (UbD / Backward Design)',
      'Biggs Constructive Alignment',
      'Bruner Spiral Curriculum Mapping',
      'Curriculum Pacing & Competency Blueprint'
    ],
    practicalDeliverables: [
      '১টি সম্পূর্ণ ৩-ধাপের UbD ইউনিট প্ল্যান',
      'বাৎসরিক কারিকুলাম অ্যালাইনমেন্ট ও পেসিং ম্যাট্রিক্স'
    ],
    classroomCaseStudy: {
      title: 'অধ্যায়-ভিত্তিক মুখস্থ পড়ানো থেকে দক্ষতা-ভিত্তিক ইউনিট ম্যাপে রূপান্তর',
      scenario: 'শিক্ষকরা বইয়ের অনুশীলনী শেষ করার তাড়ায় মূল ধারণাগুলো সংযুক্ত করতে পারছিলেন না।',
      solutionImpact: 'UbD-এর Essential Questions ও Backward Alignment ব্যবহার করায় শ্রেণিকক্ষের পাঠ এবং মূল্যায়ন প্রশ্নের মধ্যে ১০০% সামঞ্জস্য তৈরি হয়।'
    },
    referenceResources: [
      { title: 'Wiggins & McTighe — Understanding by Design', kind: 'কারিকুলাম গ্রন্থ' },
      { title: 'John Biggs — Constructive Alignment Guide', kind: 'অ্যাকাডেমিক ম্যানুয়াল' }
    ]
  }
};

const FRAMEWORK_OVERRIDES: Record<string, CustomSpecOverride> = {
  'pd-01-pbl': {
    targetAudience: 'সক্রিয় ও অভিজ্ঞতামূলক শিখন চালু করতে আগ্রহী সকল বিষয়ের শিক্ষক',
    prerequisites: 'পাঠ্য-শিখনফল বিশ্লেষণের প্রাথমিক ধারণা',
    learningOutcomes: [
      'সাধারণ প্রজেক্টের বদলে Gold Standard PBL ও আকর্ষণীয় Driving Question তৈরি করা।',
      'টিম কন্ট্রাক্ট, কানবান বোর্ড ও মাইলস্টোন চেক দিয়ে দলীয় কাজের সমতা নিশ্চিত করা।',
      'Gallery Walk ও পাবলিক প্রদর্শনী রুব্রিক দিয়ে দক্ষতা ও বিষয়জ্ঞান উভয়ই মূল্যায়ন করা।'
    ],
    coreFrameworks: ['Gold Standard PBL (Buck Institute)', 'Driving Question Architecture', 'Kanban Student Team Tracker', 'Kind-Specific-Helpful Peer Critique'],
    practicalDeliverables: ['২-সপ্তাহের PBL প্রজেক্ট ক্যালেন্ডার', 'টিম কন্ট্রাক্ট ও পাবলিক প্রোডাক্ট রুব্রিক'],
    classroomCaseStudy: {
      title: 'বিদ্যালয় বর্জ্য ব্যবস্থাপনা নিয়ে ৭ম শ্রেণির ২ সপ্তাহের PBL',
      scenario: 'বিজ্ঞান ও সমাজের শিক্ষার্থীরা বর্জ্য-দূষণ কেবল মুখস্থ করত।',
      solutionImpact: '“কীভাবে আমাদের স্কুলকে প্লাস্টিক-মুক্ত সবুজ ক্যাম্পাস করব?” ড্রাইভিং কোয়েশ্চেন নিয়ে শিক্ষার্থীরা কম্পোস্ট ও সচেতনতা প্রদর্শনী আয়োজন করে।'
    },
    referenceResources: [{ title: 'PBLWorks Gold Standard Project Design', kind: 'ব্লুপ্রিন্ট' }]
  },
  'pd-02-assessment-literacy': {
    targetAudience: 'প্রশ্নপত্র প্রণেতা, পরীক্ষক ও সকল বিষয়ের শ্রেণিশিক্ষক',
    prerequisites: 'মূল্যায়ন ও নম্বর প্রদানের মৌলিক অভিজ্ঞতা',
    learningOutcomes: [
      'Specification Table (ব্লুপ্রিন্ট) ব্যবহার করে সুষম ও নির্ভরযোগ্য প্রশ্নপত্র তৈরি।',
      'Formative ও Summative মূল্যায়নের সঠিক ভারসাম্য এবং কার্যকর স্কোরবিহীন ফিডব্যাক প্রদান।',
      'রুব্রিক ও আইটেম বিশ্লেষণের মাধ্যমে প্রশ্নের মান যাচাই ও উন্নয়ন।'
    ],
    coreFrameworks: ['Assessment Blueprint / Test Spec Matrix', 'Bloom’s Cognitive Matrix', 'Formative vs Summative Loop', 'Item Difficulty & Distractor Analysis'],
    practicalDeliverables: ['বিষয়ভিত্তিক Test Specification Matrix', 'শিক্ষার্থীর জন্য Growth-Oriented ফিডব্যাক ব্যাংক'],
    classroomCaseStudy: {
      title: 'প্রশ্নের ব্লুপ্রিন্ট ব্যবহারে রোট মেমোরাইজেশন কমানো',
      scenario: 'পরীক্ষার ৮৫% প্রশ্ন জ্ঞানস্তরের হওয়ায় শিক্ষার্থীরা না বুঝে মুখস্থ করত।',
      solutionImpact: '৪০% অনুধাবন ও প্রয়োগস্তরের প্রশ্ন যুক্ত করায় শ্রেণিকক্ষে বুঝে পড়ার প্রবণতা স্পষ্টভাবে বৃদ্ধি পায়।'
    },
    referenceResources: [{ title: 'Dylan Wiliam — Embedded Formative Assessment', kind: 'গবেষণা গ্রন্থ' }]
  },
  'pd-03-sel': {
    targetAudience: 'শিক্ষার্থীদের মানসিক সুস্থতা ও সামাজিক দক্ষতায় মনোযোগী সকল শিক্ষক',
    prerequisites: 'কোনো পূর্বশর্ত নেই',
    learningOutcomes: [
      'CASEL-এর ৫টি SEL দক্ষতা (Self-Awareness, Self-Management, Social Awareness, Relationship, Responsible Decision) দৈনন্দিন পাঠে যুক্ত করা।',
      'Morning Mood Check-in ও Calm Corner কৌশল প্রয়োগ করে শ্রেণিকক্ষের মানসিক চাপ কমানো।',
      'শিক্ষার্থীদের মধ্যে সহমর্মিতা ও দ্বন্দ্ব নিরসনের “I-Message” সংস্কৃতি গড়ে তোলা।'
    ],
    coreFrameworks: ['CASEL 5 Core Competencies', 'Mood Meter & Check-In Routine', 'I-Message Empathetic Communication', 'Box Breathing & Co-regulation'],
    practicalDeliverables: ['সকালের ২-মিনিট SEL চেক-ইন কার্ড', 'প্রতিফলনমূলক “I-Message” পোস্টার'],
    classroomCaseStudy: {
      title: 'পরীক্ষাভীতি কমাতে ২ মিনিটের গ্রাউন্ডিং ও মুড চেক-ইন',
      scenario: 'ক্লাস টেস্টের আগে অনেক শিক্ষার্থী অতিরিক্ত উদ্বেগে অসুস্থ বোধ করত।',
      solutionImpact: '৪-৪-৪ বক্স ব্রিদিং ও পজিটিভ সেলফ-টক অনুশীলনের পর শিক্ষার্থীদের পরীক্ষার আতঙ্ক উল্লেখযোগ্যভাবে হ্রাস পায়।'
    },
    referenceResources: [{ title: 'CASEL Schoolwide SEL Framework', kind: 'ফ্রেমওয়ার্ক' }]
  },
  'pd-04-digital-content': {
    targetAudience: 'নিজের বিষয়ের মানসম্মত ভিডিও, ইনফোগ্রাফিক ও ইন্টারঅ্যাক্টিভ কনটেন্ট নির্মাতা শিক্ষক',
    prerequisites: 'ল্যাপটপ বা স্মার্টফোনে স্লাইড/ক্যানভা ব্যবহারের সাধারণ ধারণা',
    learningOutcomes: [
      'ADDIE ও Storyboard মডেলের মাধ্যমে ১–৫ মিনিটের কার্যকর মাইক্রো-লার্নিং ভিডিও তৈরি।',
      'Canva / PowerPoint দিয়ে পরিচ্ছন্ন ইনফোগ্রাফিক ও H5P ইন্টারঅ্যাক্টিভ প্রশ্ন যুক্ত করা।',
      'পরিষ্কার অডিও, সাবটাইটেল ও ক্রিয়েটিভ কমন্স (CC) লাইসেন্স মেনে ওপেন কনটেন্ট প্রকাশ।'
    ],
    coreFrameworks: ['ADDIE Instructional Design', '3-Act Micro-Video Storyboard', 'Mayer Dual-Channel Visual Design', 'Creative Commons OER Standards'],
    practicalDeliverables: ['৩-মিনিটের এক্সপ্লেইনার ভিডিও স্টোরিবোর্ড', 'একটি সম্পূর্ণ ইনফোগ্রাফিক লেসন কার্ড'],
    classroomCaseStudy: {
      title: 'হাতে-আঁকা নোটকে ইনফোগ্রাফিক ও মাইক্রো-ভিডিওতে রূপান্তর',
      scenario: 'জটিল জীববিজ্ঞান প্রক্রিয়াগুলো কেবল বর্ণনামূলক লেখায় শিক্ষার্থীরা ভুলে যেত।',
      solutionImpact: 'ভিজ্যুয়াল ফ্লোচার্ট ও ৩ মিনিটের বাংলা ব্যাখ্যা ভিডিও শেয়ার করায় পাঠ মনে রাখার হার দ্বিগুণ হয়।'
    },
    referenceResources: [{ title: 'ADDIE & Storyboarding Playbook', kind: 'ডিজাইন গাইড' }]
  },
  'pd-05-stem-steam': {
    targetAudience: 'বিজ্ঞান, গণিত, আইসিটি ও চারু-কারু শিক্ষকবৃন্দ',
    prerequisites: 'মূল শ্রেণিকক্ষ উপকরণ দিয়ে হাতে-কলমে কাজ পরিচালনার আগ্রহ',
    learningOutcomes: [
      'Ask → Imagine → Plan → Create → Improve প্রকৌশল নকশা চক্রে (EDP) পাঠ পরিচালনা।',
      'ব্যয়বহুল ল্যাব ছাড়াই স্বল্পমূল্যের স্থানীয় উপকরণ দিয়ে STEM + Arts (STEAM) প্রোটোটাইপ তৈরি।',
      'বিজ্ঞান ও গণিতের সাথে ডিজাইন থিংকিং ও নান্দনিক উপস্থাপনা যুক্ত করা।'
    ],
    coreFrameworks: ['Engineering Design Process (EDP 5-Step)', 'Low-Cost Frugal STEM Lab', 'Cross-Curricular STEAM Integration', 'Failure-as-Iteration Mindset'],
    practicalDeliverables: ['স্বল্পমূল্যের ১টি STEAM চ্যালেঞ্জ গাইড', 'শিক্ষার্থীর প্রোটোটাইপ টেস্ট লগ'],
    classroomCaseStudy: {
      title: 'কাগজ ও বাঁশের কাঠি দিয়ে সেতু নির্মাণ STEAM চ্যালেঞ্জ',
      scenario: 'বল ও ভারসাম্য অধ্যায়টি শিক্ষার্থীরা কেবল সূত্র মুখস্থ করে পরীক্ষা দিত।',
      solutionImpact: 'ত্রিভুজাকার কাঠামো দিয়ে ভার বহনকারী সেতু বানানোর চ্যালেঞ্জে তত্ত্ব ও নকশার বাস্তব সম্পর্ক পরিষ্কার হয়ে যায়।'
    },
    referenceResources: [{ title: 'NASA / Smithsonian Engineering Design Guide', kind: 'কার্যক্রম ম্যানুয়াল' }]
  },
  'pd-06-gamification': {
    targetAudience: 'ক্লাসে উৎসাহ ও সক্রিয় অংশগ্রহণ বাড়াতে আগ্রহী সকল শিক্ষক',
    prerequisites: 'কোনো পূর্বশর্ত নেই',
    learningOutcomes: [
      'পয়েন্ট-ব্যাজের বাইরে গিয়ে অর্থপূর্ণ চ্যালেঞ্জ, চয়েস ও ফিডব্যাক-লুপ (MDA/Octalysis) তৈরি।',
      'শ্রেণিকক্ষে Escape-Room ধাঁধা, কোয়েস্ট স্টেশন ও সহযোগিতামূলক টিম গেম ডিজাইন।',
      'অস্বাস্থ্যকর প্রতিযোগিতা এড়িয়ে নিজের আগের রেকর্ডের সাথে উন্নতির (Personal Best) সংস্কৃতি তৈরি।'
    ],
    coreFrameworks: ['MDA (Mechanics–Dynamics–Aesthetics)', 'Classroom Quest & Station Design', 'Cooperative Leaderboard Ethics', 'Intrinsic Reward Loops'],
    practicalDeliverables: ['৪-স্টেশনের ক্লাসরুম কোয়েস্ট প্ল্যান', 'অফলাইন টিম ব্যাজ ও অগ্রগতি ম্যাপ'],
    classroomCaseStudy: {
      title: 'পুনরালোচনা ক্লাসকে ৪-স্টেশন গণিত কোয়েস্টে রূপান্তর',
      scenario: 'রিভিশন ক্লাসে শিক্ষার্থীরা দ্রুত আগ্রহ হারিয়ে ফেলত।',
      solutionImpact: '৪টি স্টেশনের ধাঁধা সমাধান করে কোড আনলক করার খেলা যুক্ত করায় শ্রেণির ৯৫% শিক্ষার্থী শেষ মুহূর্ত পর্যন্ত সক্রিয় ছিল।'
    },
    referenceResources: [{ title: 'Yu-kai Chou Octalysis in Education', kind: 'গেমিফিকেশন ফ্রেমওয়ার্ক' }]
  },
  'pd-07-parent-engagement': {
    targetAudience: 'শ্রেণিশিক্ষক, হোম-রুম অ্যাডভাইজার ও স্কুল প্রশাসন',
    prerequisites: 'অভিভাবকদের সাথে প্রাথমিক যোগাযোগের অভিজ্ঞতা',
    learningOutcomes: [
      'শুধু অভিযোগের সময় নয়—ইতিবাচক ও নিয়মিত দ্বিমুখী যোগাযোগের রুটিন তৈরি।',
      '“Compliment Sandwich” ও সমাধানমুখী Parent-Teacher Conference পরিচালনা।',
      'শিক্ষার্থীর হোম-স্টাডি সাপোর্টে অভিভাবকদের সহজ ও বাস্তবসম্মত নির্দেশনা দেওয়া।'
    ],
    coreFrameworks: ['Epstein 6 Types of Involvement', 'Two-Way Proactive Parent Outreach', 'Solution-Focused Conference Protocol', 'Positive Home-Note Micro-Routine'],
    practicalDeliverables: ['সাপ্তাহিক পজিটিভ অভিভাবক বার্তা টেমপ্লেট', '১৫ মিনিটের Parent Conference এজেন্ডা'],
    classroomCaseStudy: {
      title: 'মাসে ২টি “ভালো খবরের” ফোন কল ও উপস্থিতি বৃদ্ধি',
      scenario: 'অভিভাবকরা শুধু খারাপ রেজাল্ট বা শাস্তির কথা শুনতেই স্কুলে আসতেন।',
      solutionImpact: 'প্রতি মাসে প্রতিটি শিক্ষার্থীর অন্তত ১টি ইতিবাচক প্রচেষ্টা অভিভাবককে জানানো শুরু করায় অভিভাবক সভায় উপস্থিতি ৪৫% থেকে ৮৮%-এ পৌঁছায়।'
    },
    referenceResources: [{ title: 'Joyce Epstein — School, Family & Community Partnerships', kind: 'গবেষণা' }]
  },
  'pd-08-digital-citizenship': {
    targetAudience: 'সকল শিক্ষক, আইসিটি শিক্ষক ও ছাত্র-সুরক্ষা কমিটির সদস্য',
    prerequisites: 'ইন্টারনেট ও সামাজিক মাধ্যমের প্রাথমিক ধারণা',
    learningOutcomes: [
      'SIFT ফ্যাক্ট-চেকিং মেথড ব্যবহার করে গুজব, ডিপফেক ও ভুয়া তথ্য শনাক্তের দক্ষতা শেখানো।',
      'ডিজিটাল ফুটপ্রিন্ট, শক্তিশালী পাসওয়ার্ড ও ব্যক্তিগত তথ্য সুরক্ষা অনুশীলন।',
      'সাইবার বুলিং প্রতিরোধ ও নিরাপদ রিপোর্টিং প্রোটোকল শ্রেণিকক্ষে কার্যকর করা।'
    ],
    coreFrameworks: ['ISTE Digital Citizen Standards', 'SIFT Fact-Checking Method', 'Digital Footprint & Privacy Hygiene', 'Cyberbullying Upstander Protocol'],
    practicalDeliverables: ['SIFT তথ্য যাচাই ওয়ার্কশিট', 'কিশোর শিক্ষার্থীদের সাইবার সেফটি গাইড'],
    classroomCaseStudy: {
      title: 'SIFT পদ্ধতিতে ভুয়া সংবাদ যাচাই ক্লাব',
      scenario: 'শিক্ষার্থীরা যাচাই না করেই অনলাইনে বিভ্রান্তিকর তথ্য শেয়ার করত।',
      solutionImpact: '৪ ধাপের SIFT (Stop, Investigate, Find, Trace) অনুশীলনের পর শিক্ষার্থীরা নিজেরাই তথ্যের মূল উৎস যাচাই করতে শুরু করে।'
    },
    referenceResources: [{ title: 'Common Sense Digital Citizenship Curriculum', kind: 'কারিকুলাম' }]
  },
  'pd-09-instructional-coaching': {
    targetAudience: 'সিনিয়র শিক্ষক, মেন্টর, বিভাগীয় প্রধান ও কোচিং টিম',
    prerequisites: 'শ্রেণিকক্ষ শিক্ষণের বাস্তব অভিজ্ঞতা',
    learningOutcomes: [
      'বিচারমূলক পর্যবেক্ষণের বদলে পার্টনারশিপ ভিত্তিক Impact Cycle কোচিং পরিচালনা।',
      'নিরপেক্ষ শ্রেণিকক্ষ তথ্য রেকর্ড করে শক্তিশালী প্রতিফলনমূলক প্রশ্ন করা।',
      'বিদ্যালয়ে ছোট ছোট PLC ও Peer-Observation জোড়া (Buddy System) গড়ে তোলা।'
    ],
    coreFrameworks: ['Jim Knight Impact Cycle (Identify–Learn–Improve)', 'Non-Judgmental Evidence Capture', 'Reflective Coaching Questions', 'Peer Lesson Study'],
    practicalDeliverables: ['১৫-মিনিটের পিয়ার-অবজারভেশন সংলাপ গাইড', 'কোচিং গোল-সেটিং কার্ড'],
    classroomCaseStudy: {
      title: 'শিক্ষক-জুটির পারস্পরিক পিয়ার কোচিং',
      scenario: 'নবীন শিক্ষকরা একা ক্লাস সামলাতে হিমশিম খেতেন কিন্তু পরিদর্শনের ভয়ে সাহায্য চাইতেন না।',
      solutionImpact: 'সাপ্তাহিক ১৫ মিনিটের অ-মূল্যায়নমূলক পিয়ার-অবজারভেশন চালু করায় শিক্ষকদের আত্মবিশ্বাস ও কৌশলগত দক্ষতা দ্রুত বাড়ে।'
    },
    referenceResources: [{ title: 'Jim Knight — The Impact Cycle', kind: 'কোচিং গ্রন্থ' }]
  },
  'pd-10-data-analytics': {
    targetAudience: 'সকল বিষয়ের শিক্ষক, পরীক্ষা নিয়ন্ত্রক ও একাডেমিক সমন্বয়ক',
    prerequisites: 'গড়, শতকরা ও স্প্রেডশিটের মৌলিক ধারণা',
    learningOutcomes: [
      'ক্লাস টেস্ট ও উপস্থিতির ডেটা থেকে Learning Gap ও Item-Level দুর্বলতা চিহ্নিত করা।',
      'Attendance, Behavior ও Coursework (ABC) সূচক দেখে ঝুঁকিপূর্ণ শিক্ষার্থী আগাম শনাক্ত করা।',
      'তথ্যের গোপনীয়তা বজায় রেখে রিমিডিয়াল গ্রুপ গঠন ও ডেটা-ভিত্তিক পাঠ পরিকল্পনা নেওয়া।'
    ],
    coreFrameworks: ['ABC Early Warning Indicators', 'Item-Level Error Pattern Matrix', 'Data-Driven Instruction (DDI) Cycle', 'Student Data Privacy Standards'],
    practicalDeliverables: ['১-পাতার ক্লাস লার্নিং গ্যাপ হিটম্যাপ', 'ABC আর্লি ওয়ার্নিং ট্র্যাকার'],
    classroomCaseStudy: {
      title: 'আইটেম অ্যানালাইসিস দিয়ে ৭০% ভুল হওয়া ধারণার পুনরাবৃত্তি',
      scenario: 'শুধু মোট গড় নম্বর দেখার কারণে নির্দিষ্ট কোন অধ্যায়ে সবাই আটকাচ্ছে তা বোঝা যেত না।',
      solutionImpact: 'প্রশ্নভিত্তিক সঠিক উত্তরের হার বিশ্লেষণ করে ২টি নির্দিষ্ট উপ-বিষয়ে ১০ মিনিটের মাইক্রো-রিভিউ দেওয়ায় পরের মূল্যায়নে উন্নতি ঘটে।'
    },
    referenceResources: [{ title: 'Paul Bambrick-Santoyo — Driven by Data', kind: 'ডেটা গাইড' }]
  },
  'pd-11-child-safeguarding': {
    targetAudience: 'প্রত্যেক শিক্ষক, হোস্টেল তত্ত্বাবধায়ক ও বিদ্যালয় স্টাফ',
    prerequisites: 'কোনো পূর্বশর্ত নেই; সব শিক্ষকের জন্য বাধ্যতামূলক মৌলিক দক্ষতা',
    learningOutcomes: [
      'শারীরিক, মানসিক, অবহেলা ও অনলাইন ঝুঁকির প্রাথমিক সতর্ক সংকেত চেনা।',
      'বুলিং প্রতিরোধে Zero-Tolerance ও Bystander-to-Upstander সংস্কৃতি তৈরি।',
      'গোপনীয়তা বজায় রেখে নিরাপদ রিপোর্টিং ও পজিটিভ ডিসিপ্লিন প্রোটোকল অনুসরণ।'
    ],
    coreFrameworks: ['UNESCO Safe Schools & Child Protection Policy', 'Notice–Respond–Report Protocol', 'Anti-Bullying Upstander Model', 'Positive Non-Violent Discipline'],
    practicalDeliverables: ['শ্রেণিকক্ষ নিরাপদ অঞ্চল (Safe Zone) নীতিমালা', 'বুলিং-বিরোধী ও পজিটিভ আচরণ পরিকল্পনা'],
    classroomCaseStudy: {
      title: '“নিরাপদ বন্ধু ও হেল্প-বক্স” উদ্যোগে গোপন বুলিং প্রতিরোধ',
      scenario: 'নীরবে টিফিন বা টিপ্পনীমূলক বুলিংয়ের শিকার শিক্ষার্থীরা ভয়ে কাউকে বলতে পারত না।',
      solutionImpact: 'নাম-পরিচয় গোপন রেখে মতামত জানানোর বক্স ও শ্রেণিশিক্ষকের সপ্তাহান্তিক ফলো-আপ চালু করায় নিরাপদ পরিবেশ ফিরে আসে।'
    },
    referenceResources: [{ title: 'UNICEF Child Safeguarding Toolkit for Schools', kind: 'সুরক্ষা নীতিমালা' }]
  },
  'pd-12-differentiated-instruction': {
    targetAudience: 'বহু-স্তরের শিক্ষার্থী সমৃদ্ধ শ্রেণিকক্ষের সকল শিক্ষক',
    prerequisites: 'প্রাথমিক পাঠ পরিকল্পনা অভিজ্ঞতা',
    learningOutcomes: [
      'শিক্ষার্থীর Readiness, Interest ও Learning Profile অনুযায়ী Content, Process ও Product ভিন্নভাবে সাজানো।',
      'Choice Board, Tiered Task ও লার্নিং স্টেশন পরিচালনা।',
      'পিছিয়ে থাকা শিক্ষার্থীর জন্য মর্যাদাপূর্ণ Remedial Scaffold ও দ্রুতগামীদের জন্য Enrichment দেওয়া।'
    ],
    coreFrameworks: ['Carol Ann Tomlinson Differentiated Instruction', 'Content–Process–Product–Environment Matrix', '3×3 Choice Board & Tiered Tasks', 'Station Rotation Remedial Model'],
    practicalDeliverables: ['৩-স্তরের Tiered লেসন ওয়ার্কশিট', '৯-বক্সের শিক্ষার্থী Choice Board'],
    classroomCaseStudy: {
      title: 'একই শ্রেণিতে ৩-স্তরের টাস্ক কার্ডে সবার সাফল্য',
      scenario: 'একই অনুশীলনী দ্রুতগামীদের কাছে বিরক্তিকর এবং ধীরগামীদের কাছে অসম্ভব মনে হতো।',
      solutionImpact: 'Core, Challenge ও Support—এই ৩টি রঙ-বিহীন ধাপভিত্তিক টাস্ক কার্ড দেওয়ায় সবাই নিজের সক্ষমতা অনুযায়ী সফল হতে শুরু করে।'
    },
    referenceResources: [{ title: 'Tomlinson — How to Differentiate Instruction', kind: 'পেডাগজি গ্রন্থ' }]
  },
  'pd-13-21st-century-skills': {
    targetAudience: 'সকল বিষয়ের শিক্ষক যারা শিক্ষার্থীদের বাস্তব জীবনের উপযোগী করে গড়তে চান',
    prerequisites: 'কোনো পূর্বশর্ত নেই',
    learningOutcomes: [
      'Critical Thinking, Creativity, Collaboration ও Communication (4Cs)-কে নিয়মিত পাঠ্যবইয়ের প্রশ্নে যুক্ত করা।',
      'Socratic Seminar, Think-Pair-Share ও Structured Controversy পরিচালনা।',
      'নতুন সমস্যার বহুমুখী সমাধান ভাবার (Divergent Thinking) কৌশল শেখানো।'
    ],
    coreFrameworks: ['P21 Framework & 4Cs Matrix', 'Socratic Questioning & Debate', 'SCAMPER Creative Thinking Tool', 'Structured Team Roles'],
    practicalDeliverables: ['4Cs-সমৃদ্ধ সাপ্তাহিক পাঠ তালিকা', 'Socratic Seminar প্রশ্ন কাঠামো'],
    classroomCaseStudy: {
      title: 'সাপ্তাহিক ১৫-মিনিট “কেন ও কীভাবে” সংলাপ ক্লাব',
      scenario: 'শিক্ষার্থীরা প্রশ্নের উত্তর শুধু হ্যাঁ/না বা এক কথায় দিত।',
      solutionImpact: '“উত্তরের পেছনের যুক্তি ও প্রমাণ দাও” ফ্রেম প্রয়োগ করায় শিক্ষার্থীদের বিশ্লেষণী ও মৌখিক প্রকাশভঙ্গি দ্রুত উন্নত হয়।'
    },
    referenceResources: [{ title: 'Battelle for Kids P21 Framework', kind: 'দক্ষতা মানদণ্ড' }]
  },
  'pd-14-competency-based-ed': {
    targetAudience: 'যোগ্যতাভিত্তিক ও অভিজ্ঞতামূলক কারিকুলাম বাস্তবায়নকারী শিক্ষকবৃন্দ',
    prerequisites: 'কারিকুলাম শিখনফল সম্পর্কে মৌলিক জ্ঞান',
    learningOutcomes: [
      'সময়-ভিত্তিক পাঠের বদলে দক্ষতা-অর্জন ও Mastery Learning-কে অগ্রাধিকার দেওয়া।',
      'জ্ঞান, দক্ষতা ও দৃষ্টিভঙ্গির সমন্বয়ে বাস্তব পারফরম্যান্স টাস্ক তৈরি।',
      'Rubric-ভিত্তিক দক্ষতা প্রোফাইল ও ধাপে ধাপে উন্নতির সুযোগ (Re-assessment Loop) নিশ্চিত করা।'
    ],
    coreFrameworks: ['Competency-Based Education (CBE) Pillars', 'GRASPS Performance Task Model', 'Mastery Progression & Retake Loop', 'KSA (Knowledge–Skills–Attitude) Rubric'],
    practicalDeliverables: ['GRASPS মডেলের ১টি পারফরম্যান্স অ্যাসেসমেন্ট', '৪-স্তরের দক্ষতা প্রগ্রেস কার্ড'],
    classroomCaseStudy: {
      title: 'মুখস্থ পরীক্ষার বদলে পারফরম্যান্স টাস্কে দক্ষতা যাচাই',
      scenario: 'শিক্ষার্থীরা ব্যাকরণের নিয়ম মুখস্থ লিখত কিন্তু বাস্তব চিঠি বা প্রতিবেদন লিখতে পারত না।',
      solutionImpact: 'বাস্তব প্রেক্ষাপটে প্রতিবেদন লেখার GRASPS টাস্ক ও পরিমার্জন সুযোগ দেওয়ায় কার্যকর লেখার দক্ষতা দৃশ্যমানভাবে বাড়ে।'
    },
    referenceResources: [{ title: 'Aurora Institute CBE Quality Principles', kind: 'মানদণ্ড গাইড' }]
  },
  'pd-15-flipped-blended': {
    targetAudience: 'অনলাইন-অফলাইন সমন্বিত পাঠদান করতে আগ্রহী শিক্ষক ও স্কুল টিম',
    prerequisites: 'ভিডিও বা ডিজিটাল রিডিং শেয়ারের সাধারণ জ্ঞান',
    learningOutcomes: [
      'ঘরে মৌলিক ধারণা (মাইক্রো-পাঠ) ও ক্লাসে উচ্চতর অনুশীলন—Flipped Classroom ডিজাইন।',
      'Station Rotation ও Flex মডেলের মাধ্যমে স্বল্প ডিজিটাল ডিভাইস নিয়েও ব্লেন্ডেড ক্লাস চালানো।',
      'অনলাইন ও অফলাইন শিক্ষার্থীদের জন্য সমানুভূতিপূর্ণ অংশগ্রহণ নিশ্চিত করা।'
    ],
    coreFrameworks: ['Flipped Bloom’s Inversion', 'Station Rotation Blended Model', 'WSQ (Watch–Summarize–Question)', 'Offline-Friendly Flipped Packet'],
    practicalDeliverables: ['WSQ গাইডেড হোম-ওয়াচিং শিট', '৩-স্টেশন ক্লাসরুম রোটেশন প্ল্যান'],
    classroomCaseStudy: {
      title: 'লো-ডেটা অডিও-স্লাইড দিয়ে গ্রামাঞ্চলে ফ্লিপড ক্লাস',
      scenario: 'দীর্ঘ ভিডিও ডাউনলোড করা সবার পক্ষে সম্ভব ছিল না।',
      solutionImpact: '২-মেগাবাইটের অডিও-নোট ও ২-পাতার ছবিযুক্ত হ্যান্ডআউট আগে দিয়ে ক্লাসে অনুশীলন করায় সমস্যা সমাধানের সময় দ্বিগুণ হয়।'
    },
    referenceResources: [{ title: 'Bergmann & Sams — Flip Your Classroom', kind: 'ব্লেন্ডেড গ্রন্থ' }]
  },
  'pd-16-research-innovation': {
    targetAudience: 'শ্রেণিকক্ষ উদ্ভাবক শিক্ষক, গবেষণা আগ্রহী ও সিনিয়র ফ্যাকাল্টি',
    prerequisites: 'শিক্ষাদান অভিজ্ঞতা ও পর্যবেক্ষণ নোট রাখার অভ্যাস',
    learningOutcomes: [
      'নিজের শ্রেণিকক্ষের বাস্তব চ্যালেঞ্জ থেকে ২–৬ সপ্তাহের ক্ষুদ্র অ্যাকশন রিসার্চ পরিচালনা।',
      'Design Thinking ব্যবহার করে কম খরচে স্বল্প-সময়ে নতুন শিক্ষণ কৌশল পরীক্ষা (Rapid Prototyping)।',
      'সহকর্মী শিক্ষকদের সম্মেলন বা জার্নালে গবেষণার ফলাফল সংক্ষিপ্ত আকারে উপস্থাপন।'
    ],
    coreFrameworks: ['Classroom Action Research (CAR)', 'Design Thinking for Educators', 'PDSA (Plan–Do–Study–Act) Rapid Cycle', 'Evidence-Based Innovation Log'],
    practicalDeliverables: ['PDSA র‍্যাপিড টেস্ট লগ', '১-পাতার ইনোভেশন পোস্টার সারসংক্ষেপ'],
    classroomCaseStudy: {
      title: '২ মিনিটের ক্লাস ওপেনিং রুটিন নিয়ে ৩-সপ্তাহের PDSA পরীক্ষা',
      scenario: 'দুপুরের পরের ক্লাসে শিক্ষার্থীদের মনোযোগ খুবই কম থাকত।',
      solutionImpact: 'শিক্ষক ২ মিনিটের “ব্রেইন পাজল ও স্ট্রেচ” পরীক্ষা করে ডেটা তুলনা করেন এবং প্রথম ১০ মিনিটে মনোযোগ ৬০% বাড়ার প্রমাণ পান।'
    },
    referenceResources: [{ title: 'IDEO Design Thinking for Educators', kind: 'উদ্ভাবন টুলকিট' }]
  },
  'pd-17-language-communication': {
    targetAudience: 'একাডেমিক ইংরেজি, পাবলিক স্পিকিং ও পেশাদার যোগাযোগ দক্ষতা বাড়াতে ইচ্ছুক শিক্ষক',
    prerequisites: 'বেসিক বাংলা ও ইংরেজি লেখাপড়ার দক্ষতা',
    learningOutcomes: [
      'ক্লাসরুমে স্পষ্ট, আত্মবিশ্বাসী কণ্ঠস্বর, পজ (Pause) ও বডি-ল্যাঙ্গুয়েজ ব্যবহার।',
      'একাডেমিক ইংরেজি ও পেশাদার ইমেইল, প্রজেক্ট রিপোর্ট ও প্রেজেন্টেশন লেখা।',
      'PREP ও Storytelling কাঠামোয় সেমিনার বা অভিভাবক সভায় প্রভাবশালী বক্তব্য প্রদান।'
    ],
    coreFrameworks: ['PREP (Point–Reason–Example–Point) Speaking', 'Classroom English Functional Phrases', 'Vocal Variety & Non-verbal Presence', 'Concise Academic Writing Structure'],
    practicalDeliverables: ['৫-মিনিটের সেমিনার পিচ ও স্লাইড স্ক্রিপ্ট', '৩০টি কার্যকর ক্লাসরুম-ইংরেজি ফ্রেজ কার্ড'],
    classroomCaseStudy: {
      title: 'শিক্ষকের দ্বিভাষিক ক্লাসরুম নির্দেশনা ও উপস্থাপনায় আত্মবিশ্বাস',
      scenario: 'ইংরেজি মাধ্যমে বা সেমিনারে কথা বলার সময় জড়তা কাজ করত।',
      solutionImpact: 'PREP ফর্মুলা ও ৩০টি দৈনন্দিন ক্লাসরুম ফ্রেজ নিয়মিত অনুশীলনের পর শিক্ষকরা সাবলীলভাবে সেশন পরিচালনা শুরু করেন।'
    },
    referenceResources: [{ title: 'Academic Presentation & Classroom English Pack', kind: 'ভাষা গাইড' }]
  },
  'pd-18-neuroeducation': {
    targetAudience: 'মস্তিষ্কের শিখন-বিজ্ঞান অনুযায়ী শিক্ষণ কৌশল সাজাতে আগ্রহী সকল শিক্ষক',
    prerequisites: 'কোনো পূর্বশর্ত নেই',
    learningOutcomes: [
      'Working Memory-এর সীমা (৪±১ চাংক) বুঝে নির্দেশনা ছোট ও স্পষ্ট অংশে ভাগ করা।',
      'Active Retrieval Practice, Spaced Repetition ও Interleaving দিয়ে দীর্ঘস্থায়ী স্মৃতি তৈরি।',
      'মানসিক চাপ কমাতে আবেগীয় নিরাপত্তা ও ১০–১২ মিনিট পরপর ব্রেন-ব্রেক যুক্ত করা।'
    ],
    coreFrameworks: ['Cognitive Load & Working Memory Theory', 'Retrieval Practice & Spacing Effect', 'Dual Coding (Visual + Verbal)', 'Neuroplasticity & Growth Mindset'],
    practicalDeliverables: ['১-সপ্তাহের স্পেসড রিভিউ শিডিউল', 'Dual-Coding ভিজ্যুয়াল নোট টেমপ্লেট'],
    classroomCaseStudy: {
      title: 'র‍্যাট-রিডিং বাদ দিয়ে ১০-মিনিট রিট্রিভাল কুইজ ও ছবি-নোট',
      scenario: 'শিক্ষার্থীরা বারবার একই অনুচ্ছেদ পড়ত কিন্তু ১ সপ্তাহ পরই ভুলে যেত।',
      solutionImpact: 'বই বন্ধ করে ৩ মিনিটের “ব্রেইন ডাম্প” ও ১-৪-৭ দিনের ব্যবধানে পুনরাবৃত্তি চালুর পর মাসিক পরীক্ষার ধারণক্ষমতা অনেক বাড়ে।'
    },
    referenceResources: [{ title: 'Pooja Agarwal — Powerful Teaching (Retrieval Science)', kind: 'শিখন বিজ্ঞান গ্রন্থ' }]
  },
  'pd-19-problem-based-learning': {
    targetAudience: 'বিজ্ঞান, সমাজবিজ্ঞান, ব্যবসা ও গণিতে অনুসন্ধানভিত্তিক পাঠদানকারী শিক্ষক',
    prerequisites: 'শ্রেণিকক্ষ দলীয় আলোচনা পরিচালনার সাধারণ অভিজ্ঞতা',
    learningOutcomes: [
      'সম্মুখ-উত্তরের বদলে বাস্তব ও অস্পষ্ট (Ill-Structured) সমস্যা দিয়ে অনুসন্ধান শুরু করা।',
      'Maastricht 7-Jump ও Inquiry Cycle ধাপে শিক্ষার্থীদের যুক্তি-তর্ক ও গবেষণা পরিচালনা।',
      '“Need-to-Know” তালিকা তৈরি করে শিক্ষার্থীদের স্ব-চালিত শেখা (Self-Directed Learning) উৎসাহিত করা।'
    ],
    coreFrameworks: ['Maastricht 7-Jump PrBL Process', 'Ill-Structured Problem Design', 'Need-to-Know Inquiry Board', 'Claim–Evidence–Reasoning (CER)'],
    practicalDeliverables: ['১টি স্থানীয় কেস-ভিত্তিক PrBL সমস্যা কার্ড', 'CER যুক্তি বিশ্লেষণ ওয়ার্কশিট'],
    classroomCaseStudy: {
      title: 'স্থানীয় পানির সমস্যা নিয়ে ৯ম শ্রেণির PrBL অনুসন্ধান',
      scenario: 'ভূগোল ও রসায়ন শিক্ষার্থীরা পাঠ্যবইয়ের বাইরে বাস্তব সংযোগ পেত না।',
      solutionImpact: 'স্থানীয় পানির pH ও দূষণ কেস সমাধান করতে গিয়ে শিক্ষার্থীরা নিজেই পরীক্ষা ও যুক্তিসঙ্গত সুপারিশ তৈরি করে।'
    },
    referenceResources: [{ title: 'Hmelo-Silver — Problem-Based Learning Guide', kind: 'পেডাগজি গবেষণা' }]
  },
  'pd-20-teacher-wellbeing': {
    targetAudience: 'কর্মচাপ ও বার্নআউট প্রতিরোধ করে দীর্ঘমেয়াদে প্রাণবন্ত থাকতে চাওয়া সকল শিক্ষক',
    prerequisites: 'কোনো পূর্বশর্ত নেই',
    learningOutcomes: [
      'বার্নআউটের ৩টি প্রাথমিক লক্ষণ শনাক্ত ও ব্যক্তিগত শক্তি পুনর্গঠনের পরিকল্পনা নেওয়া।',
      '“Work-Day Shutdown Ritual” ও কাজের অগ্রাধিকার (Eisenhower Matrix) দিয়ে সময় বাঁচানো।',
      'মাইন্ডফুলনেস, পিয়ার-সাপোর্ট ও স্বাস্থ্যকর সীমারেখা (Boundaries) তৈরি করা।'
    ],
    coreFrameworks: ['Maslach Burnout Prevention Model', 'Teacher Energy & Boundary Audit', '5-Minute Micro-Recovery Habits', 'Collegial Peer Support Circle'],
    practicalDeliverables: ['ব্যক্তিগত বার্নআউট প্রতিরোধ ও শাটডাউন রুটিন', 'অগ্রাধিকারমূলক সাপ্তাহিক এনার্জি প্ল্যান'],
    classroomCaseStudy: {
      title: 'অপ্রয়োজনীয় খাতা-কাজ কমিয়ে শিক্ষকের কর্মঘণ্টা ও মানসিক স্বস্তি বৃদ্ধি',
      scenario: 'রাত জেগে সব খাতা লাল কালিতে সংশোধন করতে গিয়ে শিক্ষকরা চরম ক্লান্ত হয়ে পড়তেন।',
      solutionImpact: 'সপ্তাহে ১ দিন পিয়ার-রিভিউ ও স্যাম্পল-ফিডব্যাক চালু করায় শিক্ষকদের সাপ্তাহিক ৫ ঘণ্টা চাপ কমে এবং ক্লাস-উৎসাহ ফিরে আসে।'
    },
    referenceResources: [{ title: 'Elena Aguilar — Onward (Cultivating Resilience)', kind: 'ওয়েলবিয়িং গ্রন্থ' }]
  },
  'pd-21-academic-integrity-ai': {
    targetAudience: 'উচ্চ শ্রেণির শিক্ষক, অ্যাসাইনমেন্ট মূল্যায়নকারী ও গবেষণা তত্ত্বাবধায়ক',
    prerequisites: 'এআই ও অ্যাসাইনমেন্ট ডিজাইন সম্পর্কে মৌলিক ধারণা',
    learningOutcomes: [
      'AI-যুগে কপি-পেস্ট রোধ করে Process-Focused ও মৌখিক-ব্যাখ্যা নির্ভর অ্যাসাইনমেন্ট তৈরি।',
      'শিক্ষার্থীদের AI Disclosure Statement (কখন, কীভাবে এআই ব্যবহার করেছে) শেখানো।',
      'সঠিক সাইটেশন, প্লেজিয়ারিজম সচেতনতা ও তথ্যের যাচাইযোগ্যতা নিশ্চিত করা।'
    ],
    coreFrameworks: ['AI Assessment Scale (No-AI to Full-AI)', 'Process-Over-Product Verification', 'Student AI Transparency & Citation Protocol', 'Fact-Check & Attribution Habits'],
    practicalDeliverables: ['শ্রেণির জন্য ৫-স্তরের AI ব্যবহার নীতিমালা', 'AI-প্রুফ অ্যাসাইনমেন্ট রুব্রিক'],
    classroomCaseStudy: {
      title: '“২-মিনিটের মৌখিক ডিফেন্স” যুক্ত করে অ্যাসাইনমেন্টের সততা রক্ষা',
      scenario: 'শিক্ষার্থীরা ঘরে বসে হুবহু AI-জেনারেটেড রচনা জমা দিচ্ছিল।',
      solutionImpact: 'খসড়া নোট ও ২ মিনিটের ক্লাস-প্রেজেন্টেশন যুক্ত করায় শিক্ষার্থীরা নিজেদের ভাবনায় লিখতে ও AI-কে কেবল সহায়ক হিসেবে ব্যবহার করতে শেখে।'
    },
    referenceResources: [{ title: 'AI Assessment Scale (Perkins et al.)', kind: 'অ্যাসেসমেন্ট মডেল' }]
  },
  'pd-22-subject-pedagogy': {
    targetAudience: 'বিজ্ঞান, গণিত, ইংরেজি ও মানবিক বিষয়ের বিশেষজ্ঞ হতে চাওয়া শিক্ষকবৃন্দ',
    prerequisites: 'নিজ বিষয়ের পাঠ্যবই ও শিখনফল সম্পর্কে ধারণা',
    learningOutcomes: [
      'গণিতের CRA (Concrete–Representational–Abstract) পদ্ধতিতে বিমূর্ত ধারণা সহজ করা।',
      'রসায়ন ও পদার্থবিজ্ঞানে Johnstone’s Triangle (Macro–Submicro–Symbolic) ও ভুল ধারণা (Misconception) দূর করা।',
      'ইংরেজি ও ভাষায় CLT এবং Task-Based Language Teaching (TBLT) দিয়ে ৪ দক্ষতার সমন্বয়।'
    ],
    coreFrameworks: ['Shulman Pedagogical Content Knowledge (PCK)', 'CRA Math Progression', 'Johnstone’s Science Triangle', 'CLT & TBLT Language Pedagogy'],
    practicalDeliverables: ['নিজ বিষয়ভিত্তিক Misconception-Buster লেসন কার্ড', 'CRA / CLT ভিত্তিক ৪৫-মিনিট মডেল পাঠ'],
    classroomCaseStudy: {
      title: 'ভগ্নাংশ ও রাসায়নিক সমীকরণে মূর্ত-থেকে-বিমূর্ত রূপান্তর',
      scenario: 'শিক্ষার্থীরা সরাসরি প্রতীক ও সূত্র লিখতে গিয়ে মৌলিক ভুল করত।',
      solutionImpact: 'প্রথমে কাগজ কেটে বা মডেল দেখিয়ে, তারপর ছবি এঁকে, শেষে প্রতীক শেখানোয় ধারণাগত নির্ভুলতা উল্লেখযোগ্যভাবে বৃদ্ধি পায়।'
    },
    referenceResources: [{ title: 'Shulman PCK & Subject Didactics Compendium', kind: 'বিষয়ভিত্তিক গাইড' }]
  },
  'pd-23-instructional-supervision': {
    targetAudience: 'প্রধান শিক্ষক, সহকারী প্রধান, একাডেমিক ডিন ও বিষয় কো-অর্ডিনেটর',
    prerequisites: 'বিদ্যালয় পরিচালনা বা বিভাগীয় সমন্বয়ের অভিজ্ঞতা',
    learningOutcomes: [
      'ভয়ভীতিমূলক পরিদর্শনের বদলে ৩-ধাপের ক্লিনিক্যাল সুপারভিশন (Pre → Selective Verbatim → Post) পরিচালনা।',
      '৫–৭ মিনিটের নিয়মিত Learning Walkthrough করে স্কুল-স্তরের প্যাটার্ন বিশ্লেষণ।',
      'SBI মডেলে নিরপেক্ষ ফিডব্যাক ও ডিফারেন্সিয়েটেড গ্রোথ প্ল্যান প্রণয়ন।'
    ],
    coreFrameworks: ['Goldhammer Clinical Supervision Cycle', '5-Minute Learning Walkthrough Look-Fors', 'Glickman Differentiated Supervision', 'SBI Coaching Feedback'],
    practicalDeliverables: ['ক্লিনিক্যাল অবজারভেশন স্ক্রিপ্ট টেমপ্লেট', 'সাপ্তাহিক লার্নিং ওয়াক-থ্রু ড্যাশবোর্ড'],
    classroomCaseStudy: {
      title: 'লার্নিং ওয়াক-থ্রু ডেটায় স্কুলব্যাপী প্রশ্ন-কৌশলের উন্নতি',
      scenario: 'একজন প্রধান শিক্ষক বছরে কেবল ১ বার মূল্যায়ন করতেন, ফলে শিক্ষণমানের ধারাবাহিক চিত্র পাওয়া যেত না।',
      solutionImpact: 'সপ্তাহে ৪টি ক্লাসে ৫ মিনিটের ওয়াক-থ্রু ও মাসিক PLC আলোচনায় সব শিক্ষকের উচ্চতর প্রশ্ন করার হার ৩২% থেকে ৭৪%-এ উন্নীত হয়।'
    },
    referenceResources: [{ title: 'Glickman — Supervision and Instructional Leadership', kind: 'সুপারভিশন গ্রন্থ' }]
  },
  'pd-24-strategic-planning-qa': {
    targetAudience: 'প্রিন্সিপাল, উপাধ্যক্ষ, গভর্নিং বডি প্রতিনিধি ও কোয়ালিটি অ্যাসিউরেন্স টিম',
    prerequisites: 'প্রতিষ্ঠানিক পরিকল্পনা ও মূল্যায়নের প্রাথমিক ধারণা',
    learningOutcomes: [
      'SWOT/TOWS ও স্টেকহোল্ডার অংশগ্রহণের মাধ্যমে বাস্তবসম্মত School Improvement Plan (SIP) প্রণয়ন।',
      'Lead ও Lag একাডেমিক KPI নির্ধারণ করে ১-পাতার স্কুল কোয়ালিটি ড্যাশবোর্ড পরিচালনা।',
      'PDCA ক্রমাগত উন্নয়ন চক্রে বিদ্যালয়ের অভ্যন্তরীণ Quality Assurance অডিট সম্পন্ন করা।'
    ],
    coreFrameworks: ['School Improvement Plan (SIP) & TOWS', 'Lead vs Lag Academic KPIs', 'Deming PDCA Quality Cycle', 'Internal Academic QA Audit'],
    practicalDeliverables: ['বিদ্যালয়ের ৯০-দিনের অ্যাকশন ও KPI ড্যাশবোর্ড', 'অভ্যন্তরীণ মান-নিশ্চয়তা অডিট চেকলিস্ট'],
    classroomCaseStudy: {
      title: 'Lead KPI ট্র্যাক করে বোর্ড ফলাফলের আগেই ঝুঁকি মোকাবিলা',
      scenario: 'শুধু বার্ষিক ফলাফলের (Lag KPI) অপেক্ষায় থাকায় দুর্বল ব্যাচকে সময়মতো সহায়তা দেওয়া যেত না।',
      solutionImpact: 'পাক্ষিক উপস্থিতি ও রুব্রিক-স্কোরের মতো Lead KPI ট্র্যাক করায় প্রথম প্রান্তিকেই রিমিডিয়াল ব্যবস্থা নেওয়া সম্ভব হয়।'
    },
    referenceResources: [{ title: 'UNESCO School Self-Evaluation & QA Guide', kind: 'গুণমান ম্যানুয়াল' }]
  },
  'pd-25-change-management': {
    targetAudience: 'শিক্ষা প্রতিষ্ঠানে নতুন কারিকুলাম, এডটেক বা সংস্কৃতি পরিবর্তন নেতৃত্বদানকারী লিডার',
    prerequisites: 'প্রতিষ্ঠান পরিচালনা বা টিম লিডিংয়ের অভিজ্ঞতা',
    learningOutcomes: [
      'Kotter-এর ৮ ধাপ ও ADKAR মডেল ব্যবহার করে ধাপে ধাপে শিক্ষাক্রম বা প্রযুক্তি পরিবর্তন বাস্তবায়ন।',
      'শিক্ষকদের পরিবর্তনের ভয় (Resistance) সহমর্মিতার সাথে শোনা ও “Quick Wins” উদযাপন।',
      'উৎসাহী “Champion Teacher” কোয়ালিশন তৈরি করে নতুন চর্চাকে প্রতিষ্ঠানের স্থায়ী সংস্কৃতিতে রূপ দেওয়া।'
    ],
    coreFrameworks: ['Kotter 8-Step Change Model', 'Prosci ADKAR Educator Adoption', 'Rogers Diffusion of Innovations', 'Psychological Safety & Quick Wins'],
    practicalDeliverables: ['৯০-দিনের টেকসই পরিবর্তন রোডম্যাপ', 'শিক্ষক ADKAR রেডিনেস ও সাপোর্ট ম্যাপ'],
    classroomCaseStudy: {
      title: 'একসাথে চাপিয়ে না দিয়ে পাইলট চ্যাম্পিয়নের মাধ্যমে স্মার্ট LMS গ্রহণ',
      scenario: 'হঠাৎ বাধ্যতামূলক করায় সিনিয়র শিক্ষকরা নতুন ডিজিটাল সিস্টেম নিয়ে আতঙ্কিত হয়ে পড়েছিলেন।',
      solutionImpact: '৪ জন চ্যাম্পিয়ন শিক্ষকের ছোট সাফল্য (Quick Wins) সবার সামনে দেখিয়ে এবং বডি-মেন্টরিং দিয়ে ৯০ দিনে ৯২% শিক্ষকের স্বেচ্ছা অংশগ্রহণ অর্জিত হয়।'
    },
    referenceResources: [{ title: 'Kotter — Leading Change & Prosci ADKAR', kind: 'পরিবর্তন ব্যবস্থাপনা' }]
  }
};

export function getDetailedCourseSpec(course: Course): CourseDetailedSpec {
  if (course.detailedSpec) {
    return course.detailedSpec;
  }

  const academy = getAcademyMeta(course.category);
  const academyId: AcademyId = course.category;
  const override =
    COURSE_DETAIL_OVERRIDES[course.id] ?? FRAMEWORK_OVERRIDES[course.id];

  const extractedTopics = course.lessons.map((l) => l.title);
  const extractedDeliverables = course.lessons.map(
    (l) => `${l.material.title} (${l.material.classroomActivity.duration})`
  );
  const extractedFormulas = course.lessons
    .map((l) => l.material.formulaOrMetric?.label)
    .filter((x): x is string => Boolean(x));

  const weeklyRoadmap = course.lessons.map((lesson, idx) => ({
    phase: `ধাপ ০${toBengaliDigits(idx + 1)} · ${lesson.number}`,
    duration: `${lesson.durationLabel} এক্সপ্লেইনার ভিডিও + ${lesson.material.readTime}`,
    focus: lesson.title,
    deliverable: lesson.material.classroomActivity.objective
  }));

  const assessmentBreakdown = [
    {
      component: '১. Pre-Assessment ডায়াগনস্টিক',
      weight: 'প্রস্তুতিমূলক',
      criteria: 'কোর্স শুরুর আগে পূর্বজ্ঞান ও প্রশিক্ষণ চাহিদা নির্ণয়'
    },
    {
      component: '২. Micro Learning এক্সপ্লেইনার ভিডিও ও পাঠ',
      weight: '৩০%',
      criteria: `${toBengaliDigits(course.lessons.length)}টি মডিউল সম্পূর্ণ দেখা, নোট ও চেকলিস্ট অনুশীলন`
    },
    {
      component: '৩. Interactive Learning (মিনি-কুইজ ও সিনারিও)',
      weight: '২০%',
      criteria: 'ক্রম-বিন্যাস (Drag & Drop) ও শ্রেণিকক্ষ কেস-সিনারিও সমাধান'
    },
    {
      component: '৪. Practical Assignment (পেশাগত আউটপুট)',
      weight: '২৫%',
      criteria: 'নিজ শ্রেণির জন্য বাস্তব লেসন প্ল্যান, ওয়ার্কশিট বা ডিজিটাল কনটেন্ট জমা'
    },
    {
      component: '৫. Post-Assessment ও চূড়ান্ত মূল্যায়ন কুইজ',
      weight: '২৫% (পাস: ৬০%+)',
      criteria: 'র্যান্ডম ১০টি পরিস্থিতিভিত্তিক প্রশ্নে কমপক্ষে ৬০% (৬/১০) নম্বর ও CPD সনদ অর্জন'
    }
  ];

  const defaultByAcademy: Record<
    AcademyId,
    { audience: string; frameworks: string[]; refs: { title: string; kind: string }[] }
  > = {
    'teaching-excellence': {
      audience: 'প্রাথমিক, মাধ্যমিক ও উচ্চ মাধ্যমিক পর্যায়ের সকল শ্রেণিশিক্ষক',
      frameworks: ['সক্রিয় পেডাগজি', 'গঠনমূলক মূল্যায়ন', 'শ্রেণিকক্ষ প্রয়োগ মডেল'],
      refs: [{ title: 'TPACK Teaching Excellence Handbook', kind: 'পেডাগজি গাইড' }]
    },
    'digital-ai-educator': {
      audience: 'স্মার্ট ক্লাসরুম, এডটেক ও নিরাপদ এআই ব্যবহারে আগ্রহী শিক্ষক',
      frameworks: ['TPACK ও SAMR', 'ডিজিটাল কনটেন্ট ও AI এথিক্স'],
      refs: [{ title: 'TPACK Digital & AI Educator Toolkit', kind: 'ডিজিটাল ম্যানুয়াল' }]
    },
    'child-development-wellbeing': {
      audience: 'শিশু মনোবিজ্ঞান, SEL, অন্তর্ভুক্তিমূলক শিক্ষা ও সুরক্ষায় নিবেদিত শিক্ষক',
      frameworks: ['UDL ও CASEL SEL', 'শিশু সুরক্ষা ও মস্তিষ্কভিত্তিক শিখন'],
      refs: [{ title: 'Child Development & Safe Classroom Compendium', kind: 'সুরক্ষা গাইড' }]
    },
    'professional-growth': {
      audience: 'মেন্টর, গবেষক ও পেশাগত দক্ষতা উন্নয়নে আগ্রহী শিক্ষকবৃন্দ',
      frameworks: ['Instructional Coaching', 'Action Research ও 4Cs'],
      refs: [{ title: 'Professional Growth & PLC Field Guide', kind: 'পেশাগত গাইড' }]
    },
    'educational-leadership': {
      audience: 'প্রধান শিক্ষক, সহকারী প্রধান, বিভাগীয় প্রধান ও একাডেমিক কো-অর্ডিনেটর',
      frameworks: ['Clinical Supervision', 'SIP & Quality Assurance', 'Change Management'],
      refs: [{ title: 'Educational Leadership & QA Framework', kind: 'লিডারশীপ ম্যানুয়াল' }]
    }
  };

  const fallbackMeta = defaultByAcademy[academyId];

  return {
    targetAudience: override?.targetAudience ?? fallbackMeta.audience,
    prerequisites:
      override?.prerequisites ??
      'শ্রেণিকক্ষ শিক্ষণের প্রাথমিক অভিজ্ঞতা ও শেখার আগ্রহ',
    studyMode: `${academy?.code ?? 'TPACK Academy'} · ৫-ধাপের Micro Learning + Interactive Lab + CPD Practicum`,
    learningOutcomes:
      override?.learningOutcomes ??
      extractedTopics.map((topic) => `“${topic}” বিষয়ে কার্যকর কৌশল শ্রেণিকক্ষে প্রয়োগের সক্ষমতা অর্জন।`),
    coreFrameworks:
      override?.coreFrameworks ??
      (extractedFormulas.length > 0 ? extractedFormulas : fallbackMeta.frameworks),
    practicalDeliverables:
      override?.practicalDeliverables ?? extractedDeliverables,
    classroomCaseStudy: override?.classroomCaseStudy ?? {
      title: `${course.title} — শ্রেণিকক্ষ প্রয়োগ উদাহরণ`,
      scenario: course.description,
      solutionImpact:
        course.lessons[0]?.material.classroomActivity.objective ??
        'নিয়মিত প্রয়োগের মাধ্যমে শিক্ষার্থীর সক্রিয় অংশগ্রহণ ও শিখনফল বৃদ্ধি।'
    },
    weeklyRoadmap,
    assessmentBreakdown,
    referenceResources: override?.referenceResources ?? fallbackMeta.refs
  };
}
