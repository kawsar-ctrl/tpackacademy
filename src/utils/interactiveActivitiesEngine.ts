import { ACADEMY_QUESTION_BANK } from '../data/academyQuestionBank';
import { getDetailedCourseSpec } from '../data/courseDetailsCatalog';
import type { AcademyId, Course } from '../types/lms';
import { shuffleArray } from './assessmentBank';
import { toBengaliDigits } from './lmsHelpers';
import {
  buildInteractiveActivities,
  type DragDropStepItem
} from './pathwayHelpers';

export interface MatchingPairItem {
  id: string;
  concept: string;
  meaning: string;
}

export interface MythFactCardItem {
  id: string;
  statement: string;
  isFact: boolean;
  explanation: string;
}

export interface FillBlankActivity {
  id: string;
  title: string;
  segments: string[]; // length === blanks.length + 1
  blanks: string[];
  wordBank: string[];
  explanation: string;
}

export interface SortingPracticeItem {
  id: string;
  text: string;
  bucket: 'effective' | 'avoid';
  reason: string;
}

export interface FlipFlashcardItem {
  id: string;
  tag: string;
  frontTitle: string;
  frontPrompt: string;
  backAnswer: string;
}

export interface InteractiveSuiteBundle {
  matchingPairs: {
    leftItems: { id: string; text: string }[];
    rightItems: { id: string; text: string }[];
  };
  mythVsFact: MythFactCardItem[];
  fillBlank: FillBlankActivity;
  sortingBins: SortingPracticeItem[];
  flashcards: FlipFlashcardItem[];
  dragDropSteps: DragDropStepItem[];
  dragDropTitle: string;
  microQuizzes: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
  scenarios: {
    context: string;
    challenge: string;
    choices: {
      text: string;
      isBest: boolean;
      feedback: string;
    }[];
  }[];
}

const ACADEMY_MYTHS: Record<
  AcademyId,
  { statement: string; explanation: string }[]
> = {
  'teaching-excellence': [
    {
      statement:
        'ভালো শ্রেণিকক্ষ ব্যবস্থাপনা মানে পুরো ৪৫ মিনিট পিনপতন নীরবতা রেখে কেবল শিক্ষক একাই কথা বলবেন।',
      explanation:
        'ভুল ধারণা (Myth)! সক্রিয় শ্রেণিকক্ষে অর্থবহ আলোচনা, জোড়ায় কাজ ও প্রশ্নোত্তরের কোলাহল শিখনেরই অংশ।'
    },
    {
      statement:
        'মূল্যায়ন রুব্রিক আগে থেকে শিক্ষার্থীদের দেখালে তারা ভালো নম্বর পাওয়ার জন্য নকল করে ফেলে, তাই এটি গোপন রাখা উচিত।',
      explanation:
        'ভুল ধারণা (Myth)! রুব্রিক আগে শেয়ার করলে শিক্ষার্থীরা মানদণ্ড বুঝতে পারে এবং স্ব-মূল্যায়নে দক্ষ হয়।'
    }
  ],
  'digital-ai-educator': [
    {
      statement:
        'স্লাইডে পুরো পাঠ্যবইয়ের অনুচ্ছেদ কপি করে ঝলমলে অ্যানিমেশন দিলেই ডিজিটাল কনটেন্ট সবচেয়ে আকর্ষণীয় হয়।',
      explanation:
        'ভুল ধারণা (Myth)! Mayer-এর নীতিমালা অনুযায়ী অতিরিক্ত টেক্সট ও অপ্রয়োজনীয় অ্যানিমেশন কগনিটিভ লোড বাড়িয়ে দেয়।'
    },
    {
      statement:
        'AI টুল ব্যবহার করে পাওয়া যেকোনো উত্তর বা তথ্য যাচাই ছাড়াই সরাসরি শ্রেণিকক্ষে ব্যবহার করা নিরাপদ।',
      explanation:
        'ভুল ধারণা (Myth)! AI হ্যালুসিনেশন করতে পারে; তাই শিক্ষকের ক্রিটিক্যাল ফ্যাক্ট-চেকিং ও পেডাগজিক্যাল পরিমার্জন অপরিহার্য।'
    }
  ],
  'child-development-wellbeing': [
    {
      statement:
        'ভুল করলে সবার সামনে শিক্ষার্থীকে কড়া তিরস্কার করলে সে পরের বার দ্রুত পড়া শিখে আসে।',
      explanation:
        'ভুল ধারণা (Myth)! জনসমক্ষে অপমান শিক্ষার্থীর মানসিক নিরাপত্তা নষ্ট করে এবং শেখার আগ্রহ কমিয়ে দেয়।'
    },
    {
      statement:
        'বিশেষ চাহিদাসম্পন্ন ও ভিন্ন শিখন-গতির শিশুদের মূল শ্রেণিকক্ষ থেকে পুরোপুরি আলাদা রাখলেই সবাই ভালো শেখে।',
      explanation:
        'ভুল ধারণা (Myth)! Universal Design for Learning (UDL) ও অন্তর্ভুক্তিমূলক কৌশলে সবাই একসাথে সমান সুযোগে শিখতে পারে।'
    }
  ],
  'professional-growth': [
    {
      statement:
        'একজন অভিজ্ঞ শিক্ষকের নিয়মিত আত্ম-প্রতিফলন বা সহকর্মীদের কাছ থেকে ফিডব্যাক নেওয়ার কোনো প্রয়োজন নেই।',
      explanation:
        'ভুল ধারণা (Myth)! Peer Observation, Lesson Study ও Action Research অভিজ্ঞ শিক্ষকদেরও প্রতিনিয়ত সমৃদ্ধ করে।'
    },
    {
      statement:
        'অভিভাবক-শিক্ষক বৈঠক মানেই শুধু শিক্ষার্থীর অভিযোগ তালিকা অভিভাবকদের হাতে ধরিয়ে দেওয়া।',
      explanation:
        'ভুল ধারণা (Myth)! ইতিবাচক অংশীদারত্ব ও সমাধানমুখী সংলাপ শিক্ষার্থীর উন্নতিতে অভিভাবককে সহায়ক শক্তি করে তোলে।'
    }
  ],
  'educational-leadership': [
    {
      statement:
        'কার্যকর স্কুল লিডারশিপ মানে শুধু প্রশাসনিক ফাইল স্বাক্ষর করা; শ্রেণিকক্ষের পাঠদান দেখা প্রধান শিক্ষকের কাজ নয়।',
      explanation:
        'ভুল ধারণা (Myth)! Instructional Leadership-এ প্রতিষ্ঠানের প্রধান ও সমন্বয়কদের মূল মনোযোগ থাকে শ্রেণিকক্ষের শিখন মানে।'
    },
    {
      statement:
        'প্রতিষ্ঠানে বড় পরিবর্তন বা নতুন প্রযুক্তি আনতে হলে কোনো প্রশিক্ষণ বা আলোচনা ছাড়াই হঠাৎ কঠোর নির্দেশ জারি করা উচিত।',
      explanation:
        'ভুল ধারণা (Myth)! Change Management-এ স্পষ্ট ভিশন, অংশগ্রহণ ও সক্ষমতা বৃদ্ধি (Capacity Building) ছাড়া পরিবর্তন টেকসই হয় না।'
    }
  ]
};

const ACADEMY_CLOZE_BANK: Record<AcademyId, FillBlankActivity[]> = {
  'teaching-excellence': [
    {
      id: 'cloze-te-1',
      title: 'কার্যকর পাঠদান ও মূল্যায়ন সূত্র গঠন',
      segments: [
        'আধুনিক শ্রেণিকক্ষে প্রথমে ',
        ' নির্ধারণ করে, শিক্ষার্থীর ',
        ' যাচাইয়ের জন্য ',
        ' ও 5E শিখন চক্র সমন্বয় করা হয়।'
      ],
      blanks: ['শিখনফল', 'অগ্রগতি', 'গঠনমূলক মূল্যায়ন'],
      wordBank: [
        'শিখনফল',
        'অগ্রগতি',
        'গঠনমূলক মূল্যায়ন',
        'মুখস্থ পরীক্ষা',
        'শাস্তিমূলক ব্যবস্থা'
      ],
      explanation:
        'Backward Design অনুযায়ী আগে শিখনফল, তারপর গঠনমূলক মূল্যায়নের প্রমাণ এবং সক্রিয় 5E কার্যক্রম সাজানো হয়।'
    },
    {
      id: 'cloze-te-2',
      title: 'বৈচিত্র্যময় শ্রেণিকক্ষে স্ক্যাফোল্ডিং নীতি',
      segments: [
        'Differentiated Instruction-এ শিক্ষক শিক্ষার্থীর সক্ষমতা অনুযায়ী ',
        ' প্রদান করেন এবং ',
        ' ব্যবহার করে ন্যায্যভাবে ',
        ' নির্ণয় করেন।'
      ],
      blanks: ['স্ক্যাফোল্ডিং', 'অ্যানালিটিক রুব্রিক', 'দক্ষতার স্তর'],
      wordBank: [
        'স্ক্যাফোল্ডিং',
        'অ্যানালিটিক রুব্রিক',
        'দক্ষতার স্তর',
        'একঘেয়ে বক্তৃতা',
        'নীরব শাস্তি'
      ],
      explanation:
        'ধাপে ধাপে স্ক্যাফোল্ডিং ও স্বচ্ছ রুব্রিক প্রতিটি শিক্ষার্থীকে নিজ গতিতে যোগ্যতা অর্জনে সাহায্য করে।'
    }
  ],
  'digital-ai-educator': [
    {
      id: 'cloze-da-1',
      title: 'TPACK ও নিরাপদ ডিজিটাল শিক্ষণ সমীকরণ',
      segments: [
        'সার্থক ডিজিটাল শিক্ষণের জন্য বিষয়জ্ঞান, ',
        ' এবং সঠিক ',
        '-র সুষম সমন্বয় জরুরি, যেখানে ',
        ' সর্বদা বজায় থাকে।'
      ],
      blanks: ['পেডাগজি', 'প্রযুক্তি', 'একাডেমিক সততা'],
      wordBank: [
        'পেডাগজি',
        'প্রযুক্তি',
        'একাডেমিক সততা',
        'কপি-পেস্ট',
        'অপ্রাসঙ্গিক অ্যানিমেশন'
      ],
      explanation:
        'TPACK মানে হলো বিষয়বস্তু, পেডাগজি ও প্রযুক্তির ভারসাম্য—যার সাথে AI ও ডিজিটাল নৈতিকতা যুক্ত থাকে।'
    },
    {
      id: 'cloze-da-2',
      title: 'মাল্টিমিডিয়া ও ব্লেন্ডেড লার্নিং ডিজাইন',
      segments: [
        '১–৫ মিনিটের ',
        ' শিক্ষার্থীদের ',
        ' কমায় এবং ক্লাসের সরাসরি সময়ে ',
        ' অনুশীলনের সুযোগ বাড়ায়।'
      ],
      blanks: ['মাইক্রো-ভিডিও', 'কগনিটিভ লোড', 'দলীয় সমস্যা সমাধান'],
      wordBank: [
        'মাইক্রো-ভিডিও',
        'কগনিটিভ লোড',
        'দলীয় সমস্যা সমাধান',
        'দীর্ঘ অনুচ্ছেদ',
        'একমুখী নীরবতা'
      ],
      explanation:
        'সংক্ষিপ্ত মাইক্রো-ভিডিও ও পরিচ্ছন্ন স্লাইড বাড়িতে শেখার পথ সহজ করে ক্লাসের সময়কে সক্রিয় করে তোলে।'
    }
  ],
  'child-development-wellbeing': [
    {
      id: 'cloze-cd-1',
      title: 'নিরাপদ ও অন্তর্ভুক্তিমূলক শ্রেণিকক্ষ সূত্র',
      segments: [
        'শ্রেণিকক্ষে ',
        ' নিশ্চিত হলে শিক্ষার্থীরা নির্ভয়ে প্রশ্ন করে; আর ',
        ' ও ',
        ' প্রতিটি শিশুর অংশগ্রহণ নিশ্চিত করে।'
      ],
      blanks: ['মানসিক নিরাপত্তা', 'সহমর্মিতা', 'UDL নীতি'],
      wordBank: [
        'মানসিক নিরাপত্তা',
        'সহমর্মিতা',
        'UDL নীতি',
        'জনসমক্ষে তিরস্কার',
        'পৃথকীকরণ'
      ],
      explanation:
        'Psychological Safety, সহমর্মিতা এবং UDL কাঠামো মিলেই আনন্দময় ও সুরক্ষিত শ্রেণিকক্ষ গড়ে ওঠে।'
    },
    {
      id: 'cloze-cd-2',
      title: 'মস্তিষ্কভিত্তিক শিখন ও SEL সমন্বয়',
      segments: [
        'দীর্ঘস্থায়ী স্মৃতি গঠনে ',
        ' কার্যকর, এবং ',
        ' শিক্ষার্থীদের ',
        ' গড়ে তোলে।'
      ],
      blanks: ['বিরতিযুক্ত অনুশীলন', 'পজিটিভ ডিসিপ্লিন', 'আত্মনিয়ন্ত্রণ'],
      wordBank: [
        'বিরতিযুক্ত অনুশীলন',
        'পজিটিভ ডিসিপ্লিন',
        'আত্মনিয়ন্ত্রণ',
        'ভয়ভীতি প্রদর্শন',
        'বিরতিহীন চাপ'
      ],
      explanation:
        'Spaced Practice ও Positive Discipline মস্তিষ্কের শিখন-সক্ষমতা ও আবেগীয় স্থিতিশীলতা বাড়ায়।'
    }
  ],
  'professional-growth': [
    {
      id: 'cloze-pg-1',
      title: 'শিক্ষকের Action Research ও PLC চক্র',
      segments: [
        'ক্লাসের বাস্তব সমস্যা সমাধানে শিক্ষক ',
        ' চক্র অনুসরণ করেন এবং ',
        '-তে সহকর্মীদের সাথে ',
        ' বিনিময় করেন।'
      ],
      blanks: ['Plan–Act–Observe–Reflect', 'PLC', 'গঠনমূলক ফিডব্যাক'],
      wordBank: [
        'Plan–Act–Observe–Reflect',
        'PLC',
        'গঠনমূলক ফিডব্যাক',
        'ব্যক্তিগত সমালোচনা',
        'মুখস্থ নোট'
      ],
      explanation:
        'Action Research ও Professional Learning Community শিক্ষককে প্রমাণভিত্তিক গবেষক ও মেন্টরে পরিণত করে।'
    },
    {
      id: 'cloze-pg-2',
      title: '২১শ শতাব্দীর দক্ষতা ও শিক্ষক সুস্থতা',
      segments: [
        '4Cs দক্ষতার মধ্যে ',
        ' ও সহযোগিতা অন্যতম; পাশাপাশি ',
        ' এড়াতে শিক্ষকের ',
        ' বজায় রাখা জরুরি।'
      ],
      blanks: ['বিশ্লেষণী চিন্তা', 'বার্নআউট', 'কর্ম-জীবন ভারসাম্য'],
      wordBank: [
        'বিশ্লেষণী চিন্তা',
        'বার্নআউট',
        'কর্ম-জীবন ভারসাম্য',
        'বিরতিহীন ওভারটাইম',
        'একাকীত্ব'
      ],
      explanation:
        'Critical Thinking ও Collaboration যেমন শিক্ষার্থীর জন্য জরুরি, তেমনি টেকসই পাঠদানের জন্য শিক্ষকের সুস্থতা অপরিহার্য।'
    }
  ],
  'educational-leadership': [
    {
      id: 'cloze-el-1',
      title: 'Instructional Leadership ও গুণগত মান চক্র',
      segments: [
        'প্রতিষ্ঠানের মানোন্নয়নে নেতা ',
        ' চক্র অনুসরণ করেন, ',
        '-এর মাধ্যমে শিখন পর্যবেক্ষণ করেন এবং ',
        ' নিশ্চিত করেন।'
      ],
      blanks: ['Plan–Do–Check–Act', 'Learning Walk-through', 'কারিকুলাম সামঞ্জস্য'],
      wordBank: [
        'Plan–Do–Check–Act',
        'Learning Walk-through',
        'কারিকুলাম সামঞ্জস্য',
        'অন্ধ আনুগত্য',
        'হঠাৎ শাস্তি'
      ],
      explanation:
        'PDCA গুণগত মান চক্র, সহায়ক Walk-through এবং Curriculum Alignment স্কুলের সামগ্রিক উৎকর্ষ নিশ্চিত করে।'
    },
    {
      id: 'cloze-el-2',
      title: 'পরিবর্তন ব্যবস্থাপনা ও শেয়ার্ড লিডারশিপ',
      segments: [
        'সফল Change Management-এ ',
        ' প্রয়োগ করে শিক্ষকদের ',
        ' বাড়ানো হয় এবং ',
        ' সিদ্ধান্ত নেওয়া হয়।'
      ],
      blanks: ['Distributed Leadership', 'সক্ষমতা', 'ডেটাভিত্তিকভাবে'],
      wordBank: [
        'Distributed Leadership',
        'সক্ষমতা',
        'ডেটাভিত্তিকভাবে',
        'একনায়কতান্ত্রিক চাপ',
        'অনুমাননির্ভরভাবে'
      ],
      explanation:
        'দায়িত্ব বণ্টন, শিক্ষকদের প্রশিক্ষণ ও ডেটা-ভিত্তিক সিদ্ধান্ত পরিবর্তনের প্রতিরোধ দূর করে।'
    }
  ]
};

const AVOID_HABITS_POOL: { text: string; reason: string }[] = [
  {
    text: 'পাঠের ধারণা না বুঝিয়ে কেবল গাইড বইয়ের উত্তর মুখস্থ করতে দেওয়া',
    reason: 'মুখস্থ-নির্ভরতা গভীর অনুধাবন ও সমস্যা সমাধানের দক্ষতা নষ্ট করে।'
  },
  {
    text: 'পুরো পিরিয়ডে শিক্ষার্থীকে প্রশ্ন করার সুযোগ না দিয়ে একটানা বক্তৃতা দেওয়া',
    reason: 'একমুখী বক্তৃতায় শিক্ষার্থীরা নিষ্ক্রিয় হয়ে পড়ে ও মনোযোগ হারায়।'
  },
  {
    text: 'পিছিয়ে পড়া শিক্ষার্থীদের অংশগ্রহণ বাদ দিয়ে কেবল প্রথম সারির শিক্ষার্থীদের পড়ানো',
    reason: 'এতে শ্রেণিকক্ষে শিখন ঘাটতি ও বৈষম্য আরও প্রকট হয়।'
  },
  {
    text: 'ক্লাসে ভুল উত্তর দিলে সবার সামনে তিরস্কার বা শাস্তির ভয় দেখানো',
    reason: 'ভয় ও লজ্জা শিক্ষার্থীর মানসিক নিরাপত্তা ও আত্মবিশ্বাস ভেঙে দেয়।'
  },
  {
    text: 'শিক্ষণের লক্ষ্য ছাড়াই শুধু আনুষ্ঠানিকতার জন্য স্লাইড বা টুল প্রদর্শন করা',
    reason: 'শিখনফল-বিহীন প্রযুক্তি ব্যবহার সময় নষ্ট করে কিন্তু শিখনে সাহায্য করে না।'
  }
];

const ACADEMY_SCENARIOS: Record<
  AcademyId,
  {
    context: string;
    challenge: string;
    choices: { text: string; isBest: boolean; feedback: string }[];
  }
> = {
  'teaching-excellence': {
    context: 'শ্রেণিকক্ষ মূল্যায়ন ও সক্রিয় পাঠদান পরিস্থিতি',
    challenge:
      'একটি দলীয় কাজে দেখলেন দুজন শিক্ষার্থী কাজটি করে ফেলছে আর বাকি তিনজন চুপচাপ তাকিয়ে আছে। এ অবস্থায় কোন পদক্ষেপটি সবচেয়ে কার্যকর?',
    choices: [
      {
        text: 'দলীয় কাজ বন্ধ করে সবাইকে চুপচাপ বই পড়তে বলা',
        isBest: false,
        feedback:
          'দলীয় কাজ বন্ধ করলে সহযোগিতামূলক দক্ষতা গড়ে ওঠে না; বরং ভূমিকা ভাগ করে দেওয়াই সমাধান।'
      },
      {
        text: 'প্রতিটি সদস্যের জন্য নির্দিষ্ট ভূমিকা (যেমন—গবেষক, লেখক, উপস্থাপক, সময়-রক্ষক) নির্ধারণ করে ২ মিনিটের চেক-ইন করা',
        isBest: true,
        feedback:
          'দারুণ সিদ্ধান্ত! নির্দিষ্ট ভূমিকা (Assigned Roles) থাকলে দলের প্রতিটি শিক্ষার্থী সক্রিয়ভাবে অবদান রাখতে বাধ্য হয়।'
      },
      {
        text: 'যারা চুপ আছে তাদের নম্বর কেটে দেওয়ার হুমকি দেওয়া',
        isBest: false,
        feedback:
          'ভয় বা হুমকি দিলে শিক্ষার্থীরা মানসিক চাপে পড়ে কিন্তু প্রকৃত অংশগ্রহণ বাড়ে না।'
      }
    ]
  },
  'digital-ai-educator': {
    context: 'স্মার্ট ক্লাসরুম ও প্রযুক্তি সমন্বয় পরিস্থিতি',
    challenge:
      'ক্লাস শুরু করার ঠিক আগে দেখলেন বিদ্যালয়ের ইন্টারনেট সংযোগ বিচ্ছিন্ন হয়ে গেছে, অথচ আপনি একটি অনলাইন কুইজ ও ভিডিও দেখানোর পরিকল্পনা করেছিলেন। কী করবেন?',
    choices: [
      {
        text: 'প্রযুক্তি কাজ করছে না বলে সেদিনের পুরো ক্লাস বাতিল বা গল্প করে কাটিয়ে দেওয়া',
        isBest: false,
        feedback:
          'প্রযুক্তি একটি মাধ্যম মাত্র; ইন্টারনেট না থাকলেও শিখনফল অর্জন অব্যাহত রাখা শিক্ষকের পেশাগত দক্ষতা।'
      },
      {
        text: 'পূর্বে প্রস্তুত রাখা অফলাইন পিডিএফ/স্লাইড বা বোর্ড ডায়াগ্রাম এবং প্রিন্টেড/মৌখিক ফিডব্যাক কার্ড দিয়ে একই শিখনফল সম্পন্ন করা',
        isBest: true,
        feedback:
          'চমৎকার TPACK প্রস্তুতি! অফলাইন ব্যাকআপ পরিকল্পনা থাকলে যেকোনো কারিগরি বিপর্যয়েও পাঠদান সাবলীল থাকে।'
      },
      {
        text: 'শিক্ষার্থীদের মোবাইল ডেটা খরচ করে অনলাইনে আসার জন্য জোর করা',
        isBest: false,
        feedback:
          'সকল শিক্ষার্থীর কাছে ডিভাইস বা ডেটা নাও থাকতে পারে; তাই অফলাইন বিকল্পই সবচেয়ে ন্যায়সঙ্গত।'
      }
    ]
  },
  'child-development-wellbeing': {
    context: 'শিশু সুরক্ষা ও মানসিক সুস্থতা পরিস্থিতি',
    challenge:
      'একজন নিয়মিত ও প্রাণবন্ত শিক্ষার্থী হঠাৎ গত এক সপ্তাহ ধরে ক্লাসে চুপচাপ থাকছে, কাজ জমা দিচ্ছে না এবং সহপাঠীদের এড়িয়ে চলছে। আপনার করণীয় কী?',
    choices: [
      {
        text: 'ক্লাসের সবার সামনে দাঁড় করিয়ে “ফাঁকিবাজি করছ কেন?” বলে বকা দেওয়া',
        isBest: false,
        feedback:
          'সবার সামনে বকা দিলে শিক্ষার্থী আরও গুটিয়ে যাবে এবং মানসিক কষ্ট বাড়বে।'
      },
      {
        text: 'ক্লাসের পরে একান্তে সহানুভূতির সাথে খোঁজ নেওয়া, মন দিয়ে শোনা এবং প্রয়োজনে স্কুল কাউন্সেলর বা অভিভাবকের সাথে সমন্বয় করা',
        isBest: true,
        feedback:
          'সর্বোত্তম সহমর্মিতাপূর্ণ পদক্ষেপ! নিরাপদ একান্ত আলাপ শিক্ষার্থীর আস্থা ফিরিয়ে আনে এবং প্রকৃত সমস্যা সমাধানে পথ দেখায়।'
      },
      {
        text: 'বিষয়টি সম্পূর্ণ উপেক্ষা করা কারণ এটি পারিবারিক ব্যাপার হতে পারে',
        isBest: false,
        feedback:
          'আচরণের আকস্মিক পরিবর্তন সুরক্ষা বা মানসিক চাপের সংকেত হতে পারে, যা শিক্ষকের নজরে আনা জরুরি।'
      }
    ]
  },
  'professional-growth': {
    context: 'সহকর্মী মেন্টরিং ও PLC পরিস্থিতি',
    challenge:
      'একজন নবীন শিক্ষকের ক্লাস পর্যবেক্ষণ করে আপনি দেখলেন তিনি বিষয়বস্তু ভালো জানলেও পুরো ক্লাস একটানা বোর্ডের দিকে তাকিয়ে কথা বলছেন। কীভাবে ফিডব্যাক দেবেন?',
    choices: [
      {
        text: 'ক্লাস শেষে আলাদা বৈঠকে তাঁর শক্তির প্রশংসা করে, ১–২টি লক্ষ্যভিত্তিক পরামর্শ (যেমন প্রতি ৫ মিনিটে শিক্ষার্থীদের প্রশ্ন করা) ও একসাথে কো-প্ল্যানিংয়ের প্রস্তাব দেওয়া',
        isBest: true,
        feedback:
          'আদর্শ Instructional Coaching! সম্মানজনক, প্রমাণভিত্তিক ও সীমিত লক্ষ্যভিত্তিক ফিডব্যাক নবীন শিক্ষককে অনুপ্রাণিত করে।'
      },
      {
        text: 'স্টাফ রুমে সবার সামনে বলা যে তাঁর ক্লাস একদমই ভালো হয়নি',
        isBest: false,
        feedback:
          'প্রকাশ্য সমালোচনা পেশাগত আস্থা নষ্ট করে এবং সহকর্মীর মনোবল ভেঙে দেয়।'
      },
      {
        text: 'কোনো মন্তব্য না করে চুপচাপ প্রধান শিক্ষকের কাছে নেতিবাচক রিপোর্ট দেওয়া',
        isBest: false,
        feedback:
          'গঠনমূলক সংলাপ ছাড়া সরাসরি অভিযোগ করলে শিক্ষকের পেশাগত উন্নয়ন ঘটে না।'
      }
    ]
  },
  'educational-leadership': {
    context: 'প্রতিষ্ঠান পরিবর্তন ও গুণগত মানোন্নয়ন পরিস্থিতি',
    challenge:
      'আপনি বিদ্যালয়ে ফরমেটিভ মূল্যায়ন ও ডিজিটাল রিপোর্ট কার্ড চালু করতে চান, কিন্তু কয়েকজন জ্যেষ্ঠ শিক্ষক অতিরিক্ত কাজের ভয়ে দ্বিমত করছেন। আপনার কৌশল কী হবে?',
    choices: [
      {
        text: 'কঠোর শোকজ নোটিশ দিয়ে পরদিন থেকেই বাধ্যতামূলক করা',
        isBest: false,
        feedback:
          'চাপিয়ে দেওয়া পরিবর্তনে প্রতিরোধ ও অসন্তোষ বাড়ে এবং মানসম্মত বাস্তবায়ন হয় না।'
      },
      {
        text: 'শিক্ষকদের উদ্বেগ শোনা, কাজের চাপ কমানোর সহজ টেমপ্লেট দেখানো, ২টি ক্লাসে পাইলট করে সাফল্য শেয়ার করা এবং হাতে-কলমে প্রশিক্ষণ দেওয়া',
        isBest: true,
        feedback:
          'অসাধারণ Change Management! সহানুভূতিশীল শ্রবণ, পাইলটিং ও সহজ সহায়তা শিক্ষকদের আস্থা জয় করে।'
      },
      {
        text: 'সব আধুনিক উদ্যোগ স্থায়ীভাবে বাতিল করে দেওয়া',
        isBest: false,
        feedback:
          'সমস্যার সমাধান না করে পিছিয়ে গেলে প্রতিষ্ঠানের গুণগত মানোন্নয়ন থমকে যাবে।'
      }
    ]
  }
};

export function buildInteractiveLearningSuite(
  course: Course,
  variationSeed = 0
): InteractiveSuiteBundle {
  const base = buildInteractiveActivities(course);
  const spec = getDetailedCourseSpec(course);
  const academyId = course.category;

  // 1. Matching Pairs (4 pairs extracted from chapters, formulas, and frameworks)
  const rawPairs: MatchingPairItem[] = [];
  course.lessons.forEach((lesson, idx) => {
    const ch = lesson.chapters[0];
    if (ch) {
      rawPairs.push({
        id: `${course.id}-mp-ch-${idx}`,
        concept: ch.title,
        meaning: ch.caption
      });
    }
    if (lesson.material.formulaOrMetric) {
      rawPairs.push({
        id: `${course.id}-mp-fm-${idx}`,
        concept: lesson.material.formulaOrMetric.label,
        meaning: lesson.material.formulaOrMetric.note
      });
    }
  });
  if (rawPairs.length < 4 && spec.learningOutcomes.length > 0) {
    spec.coreFrameworks.forEach((fw, idx) => {
      const out = spec.learningOutcomes[idx % spec.learningOutcomes.length];
      if (fw && out) {
        rawPairs.push({
          id: `${course.id}-mp-fw-${idx}`,
          concept: fw,
          meaning: out
        });
      }
    });
  }

  const rotatedPairs =
    rawPairs.length > 4
      ? [
          ...rawPairs.slice(variationSeed % rawPairs.length),
          ...rawPairs.slice(0, variationSeed % rawPairs.length)
        ]
      : rawPairs;
  const fourPairs = rotatedPairs.slice(0, 4);
  const matchingPairs = {
    leftItems: shuffleArray(
      fourPairs.map((p) => ({ id: p.id, text: p.concept }))
    ),
    rightItems: shuffleArray(
      fourPairs.map((p) => ({ id: p.id, text: p.meaning }))
    )
  };

  // 2. Myth vs Fact (2 true insights from course + 2 academy myths, shuffled)
  const factCandidates: MythFactCardItem[] = [];
  course.lessons.forEach((l, idx) => {
    const kp = l.material.keyPoints[0];
    if (kp) {
      factCandidates.push({
        id: `${course.id}-fact-${idx}`,
        statement: kp,
        isFact: true,
        explanation: `বাস্তব সত্য (Fact)! ${l.material.summary}`
      });
    }
  });
  if (factCandidates.length < 2) {
    spec.learningOutcomes.slice(0, 2).forEach((out, idx) => {
      factCandidates.push({
        id: `${course.id}-fact-out-${idx}`,
        statement: out,
        isFact: true,
        explanation: 'বাস্তব সত্য (Fact)! এটি এই মডিউলের প্রমাণভিত্তিক মূল শিখন-নীতি।'
      });
    });
  }

  const mythList = ACADEMY_MYTHS[academyId] ?? ACADEMY_MYTHS['teaching-excellence'];
  const mythCards: MythFactCardItem[] = mythList.slice(0, 2).map((m, idx) => ({
    id: `${course.id}-myth-${idx}`,
    statement: m.statement,
    isFact: false,
    explanation: m.explanation
  }));

  const mythVsFact = shuffleArray([
    ...factCandidates.slice(variationSeed % Math.max(1, factCandidates.length - 1), (variationSeed % Math.max(1, factCandidates.length - 1)) + 2),
    ...mythCards
  ]).slice(0, 4);

  // Ensure at least 4 cards if slice shifted short
  while (mythVsFact.length < 4 && factCandidates.length > 0) {
    const extra = factCandidates[mythVsFact.length % factCandidates.length];
    if (!mythVsFact.some((c) => c.id === extra.id)) {
      mythVsFact.push(extra);
    } else {
      break;
    }
  }

  // 3. Fill-in-the-Blank Word Bank
  const clozeChoices = ACADEMY_CLOZE_BANK[academyId] ?? ACADEMY_CLOZE_BANK['teaching-excellence'];
  const baseCloze = clozeChoices[variationSeed % clozeChoices.length];
  const fillBlank: FillBlankActivity = {
    ...baseCloze,
    wordBank: shuffleArray(baseCloze.wordBank)
  };

  // 4. Two-Bucket Sorting Game (3 effective course actions + 3 habits to avoid)
  const effectiveActions: SortingPracticeItem[] = [];
  course.lessons.forEach((l, idx) => {
    const act = l.material.actionChecklist[0];
    if (act) {
      effectiveActions.push({
        id: `${course.id}-sort-eff-${idx}`,
        text: act,
        bucket: 'effective',
        reason: `চমৎকার! এটি “${l.title}” বাস্তবায়নের কার্যকর শ্রেণিকক্ষ অনুশীলন।`
      });
    }
  });
  const avoidCards: SortingPracticeItem[] = shuffleArray(AVOID_HABITS_POOL)
    .slice(0, 3)
    .map((h, idx) => ({
      id: `${course.id}-sort-avoid-${idx}`,
      text: h.text,
      bucket: 'avoid',
      reason: h.reason
    }));

  const sortingBins = shuffleArray([
    ...effectiveActions.slice(0, 3),
    ...avoidCards
  ]);

  // 5. Interactive Flip Flashcards (4 cards)
  const flashcards: FlipFlashcardItem[] = [
    {
      id: `${course.id}-fc-1`,
      tag: 'মূল ধারণা',
      frontTitle: course.lessons[0]?.title ?? course.title,
      frontPrompt:
        course.lessons[0]?.chapters[0]?.title ??
        'এই মডিউলের প্রধান ভিত্তি কী?',
      backAnswer:
        course.lessons[0]?.chapters[0]?.caption ?? course.description
    },
    {
      id: `${course.id}-fc-2`,
      tag: 'সূত্র / মডেল',
      frontTitle:
        course.lessons[0]?.material.formulaOrMetric?.label ??
        spec.coreFrameworks[0] ??
        'শিক্ষণ মডেল',
      frontPrompt:
        course.lessons[0]?.material.formulaOrMetric?.expression ??
        'শ্রেণিকক্ষে এই মডেলের মূল প্রয়োগ কী?',
      backAnswer:
        course.lessons[0]?.material.formulaOrMetric?.note ??
        spec.learningOutcomes[0] ??
        'ধারণাগত স্পষ্টতা ও সক্রিয় অংশগ্রহণ।'
    },
    {
      id: `${course.id}-fc-3`,
      tag: 'বাস্তব কেস স্টাডি',
      frontTitle: spec.classroomCaseStudy.title,
      frontPrompt: spec.classroomCaseStudy.scenario,
      backAnswer: spec.classroomCaseStudy.solutionImpact
    },
    {
      id: `${course.id}-fc-4`,
      tag: 'ক্লাস প্রয়োগ কৌশল',
      frontTitle:
        course.lessons[1]?.material.classroomActivity.gradeLevel ??
        'শ্রেণিকক্ষ প্রয়োগ',
      frontPrompt:
        course.lessons[1]?.material.classroomActivity.objective ??
        course.lessons[0]?.material.classroomActivity.objective ??
        'পিরিয়ড শেষে শিক্ষার্থীর কী অর্জন হওয়া উচিত?',
      backAnswer:
        course.lessons[1]?.material.actionChecklist[0] ??
        course.lessons[0]?.material.actionChecklist[0] ??
        'গঠনমূলক ফিডব্যাক ও হাতে-কলমে অনুশীলন।'
    }
  ];

  // 6. Drag & Drop Sequence Variations (Lesson Execution Flow vs Weekly Roadmap)
  let dragDropSteps = base.dragDropSteps;
  let dragDropTitle = 'কার্ডগুলো টেনে (Drag & Drop) অথবা তীর বোতাম দিয়ে ১ → ৪ ক্রমে সাজান';
  if (variationSeed % 2 === 1 && spec.weeklyRoadmap.length >= 4) {
    const orderedRoadmap: DragDropStepItem[] = spec.weeklyRoadmap
      .slice(0, 4)
      .map((w, idx) => ({
        id: `${course.id}-rm-step-${idx + 1}`,
        label: `পর্যায় ${toBengaliDigits(idx + 1)} · ${w.phase}: ${w.focus}`,
        correctOrder: idx + 1
      }));
    dragDropSteps = [
      orderedRoadmap[2],
      orderedRoadmap[0],
      orderedRoadmap[3],
      orderedRoadmap[1]
    ];
    dragDropTitle =
      'কোর্স বাস্তবায়ন রোডম্যাপের ৪টি পর্যায় ১ → ৪ ক্রমানুসারে সাজান';
  }

  // 7. Multiple Micro-Quiz & Scenario Variations
  const academyQuizExtras = (ACADEMY_QUESTION_BANK[academyId] ?? []).slice(0, 3);
  const microQuizzes = [
    base.microQuiz,
    ...course.quiz.slice(0, 2).map((q) => ({
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation
    })),
    ...academyQuizExtras.map((q) => ({
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation
    }))
  ];

  const caseScenario = {
    context: `বাস্তব কেস স্টাডি · ${spec.classroomCaseStudy.title}`,
    challenge: `${spec.classroomCaseStudy.scenario} — এই পরিস্থিতিতে শিক্ষকের সবচেয়ে কার্যকর সিদ্ধান্ত কী হবে?`,
    choices: shuffleArray([
      {
        text: spec.classroomCaseStudy.solutionImpact,
        isBest: true,
        feedback: `চমৎকার! বাস্তব প্রয়োগে দেখা গেছে: ${spec.classroomCaseStudy.solutionImpact}`
      },
      {
        text: 'কোনো পরিবর্তন না করে একই গতানুগতিক পদ্ধতিতে পড়া চালিয়ে যাওয়া',
        isBest: false,
        feedback:
          'শিক্ষার্থীর শিখন সমস্যা চিহ্নিত হওয়ার পরও পদ্ধতি পরিবর্তন না করলে ফলাফলে উন্নতি ঘটে না।'
      },
      {
        text: 'পুরো অধ্যায়টি বাদ দিয়ে মুখস্থ প্রশ্ন দিয়ে দেওয়া',
        isBest: false,
        feedback:
          'এতে সাময়িক পরীক্ষা পার হলেও শিক্ষার্থীদের মৌলিক দক্ষতা তৈরি হয় না।'
      }
    ])
  };

  const scenarios = [
    base.scenario,
    caseScenario,
    ACADEMY_SCENARIOS[academyId] ?? ACADEMY_SCENARIOS['teaching-excellence']
  ];

  return {
    matchingPairs,
    mythVsFact,
    fillBlank,
    sortingBins,
    flashcards,
    dragDropSteps,
    dragDropTitle,
    microQuizzes,
    scenarios
  };
}
