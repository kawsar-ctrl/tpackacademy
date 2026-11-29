import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  GripVertical,
  HelpCircle,
  Layers,
  Link2,
  Puzzle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trophy
} from 'lucide-react';
import type { Course, InteractiveLearningResult } from '../types/lms';
import { buildInteractiveLearningSuite } from '../utils/interactiveActivitiesEngine';
import { toBengaliDigits } from '../utils/lmsHelpers';
import type { DragDropStepItem } from '../utils/pathwayHelpers';

export interface InteractiveLearningLabProps {
  course: Course;
  savedInteractive?: InteractiveLearningResult;
  onUpdateInteractive: (result: InteractiveLearningResult) => void;
  onNextStep: () => void;
}

type ActivityFilter =
  | 'all'
  | 'matching'
  | 'myth-fact'
  | 'fill-blank'
  | 'sorting'
  | 'flashcards'
  | 'drag-drop'
  | 'scenario-quiz';

interface SolvedFlags {
  quizChecked: boolean;
  dragDropSolved: boolean;
  scenarioSolved: boolean;
  matchingSolved: boolean;
  mythFactSolved: boolean;
  fillBlankSolved: boolean;
  flashcardsSolved: boolean;
  sortingSolved: boolean;
}

function readFlagsFromSaved(saved?: InteractiveLearningResult): SolvedFlags {
  return {
    quizChecked: Boolean(saved?.quizChecked),
    dragDropSolved: Boolean(saved?.dragDropSolved),
    scenarioSolved: Boolean(saved?.scenarioSolved),
    matchingSolved: Boolean(saved?.matchingSolved),
    mythFactSolved: Boolean(saved?.mythFactSolved),
    fillBlankSolved: Boolean(saved?.fillBlankSolved),
    flashcardsSolved: Boolean(saved?.flashcardsSolved),
    sortingSolved: Boolean(saved?.sortingSolved)
  };
}

export const InteractiveLearningLab: React.FC<InteractiveLearningLabProps> = ({
  course,
  savedInteractive,
  onUpdateInteractive,
  onNextStep
}) => {
  const [variationSeed, setVariationSeed] = useState(0);
  const [activeFilter, setActiveFilter] = useState<ActivityFilter>('all');

  const suite = useMemo(
    () => buildInteractiveLearningSuite(course, variationSeed),
    [course, variationSeed]
  );

  // Persisted milestone flags (sticky across variation previews unless course changes)
  const [flags, setFlags] = useState<SolvedFlags>(() =>
    readFlagsFromSaved(savedInteractive)
  );

  // 1. Matching Pairs state
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>(() =>
    savedInteractive?.matchingSolved
      ? suite.matchingPairs.leftItems.map((i) => i.id)
      : []
  );
  const [matchHint, setMatchHint] = useState<string | null>(null);

  // 2. Myth vs Fact state
  const [mythAnswers, setMythAnswers] = useState<Record<string, boolean>>(() =>
    savedInteractive?.mythFactSolved
      ? Object.fromEntries(suite.mythVsFact.map((m) => [m.id, m.isFact]))
      : {}
  );

  // 3. Fill in the Blank state
  const [slotValues, setSlotValues] = useState<(string | null)[]>(() =>
    savedInteractive?.fillBlankSolved
      ? [...suite.fillBlank.blanks]
      : suite.fillBlank.blanks.map(() => null)
  );
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [fillVerified, setFillVerified] = useState<boolean>(
    Boolean(savedInteractive?.fillBlankSolved)
  );

  // 4. Two-Bucket Sorting state
  const [sortAssignments, setSortAssignments] = useState<
    Record<string, 'effective' | 'avoid'>
  >(() =>
    savedInteractive?.sortingSolved
      ? Object.fromEntries(suite.sortingBins.map((s) => [s.id, s.bucket]))
      : {}
  );
  const [sortVerified, setSortVerified] = useState<boolean>(
    Boolean(savedInteractive?.sortingSolved)
  );

  // 5. Flip Flashcards state
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});
  const [masteredCards, setMasteredCards] = useState<Record<string, boolean>>(
    () =>
      savedInteractive?.flashcardsSolved
        ? Object.fromEntries(suite.flashcards.map((f) => [f.id, true]))
        : {}
  );

  // 6. Drag & Drop state
  const [dragItems, setDragItems] = useState<DragDropStepItem[]>(
    suite.dragDropSteps
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragError, setDragError] = useState<string | null>(null);
  const [boardDragSolved, setBoardDragSolved] = useState<boolean>(
    Boolean(savedInteractive?.dragDropSolved)
  );

  // 7. Micro-Quiz & Scenario cycling state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [scenarioChoice, setScenarioChoice] = useState<number | null>(null);

  const prevCourseIdRef = useRef(course.id);
  const prevSavedRef = useRef(savedInteractive);

  useEffect(() => {
    if (prevCourseIdRef.current !== course.id) {
      prevCourseIdRef.current = course.id;
      prevSavedRef.current = savedInteractive;
      const nextFlags = readFlagsFromSaved(savedInteractive);
      setFlags(nextFlags);
      setVariationSeed(0);
      setActiveFilter('all');
      setQuizIdx(0);
      setQuizChoice(null);
      setScenarioIdx(0);
      setScenarioChoice(null);

      const freshSuite = buildInteractiveLearningSuite(course, 0);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchedIds(
        nextFlags.matchingSolved
          ? freshSuite.matchingPairs.leftItems.map((i) => i.id)
          : []
      );
      setMatchHint(null);
      setMythAnswers(
        nextFlags.mythFactSolved
          ? Object.fromEntries(
              freshSuite.mythVsFact.map((m) => [m.id, m.isFact])
            )
          : {}
      );
      setSlotValues(
        nextFlags.fillBlankSolved
          ? [...freshSuite.fillBlank.blanks]
          : freshSuite.fillBlank.blanks.map(() => null)
      );
      setActiveSlot(0);
      setFillVerified(nextFlags.fillBlankSolved);
      setSortAssignments(
        nextFlags.sortingSolved
          ? Object.fromEntries(
              freshSuite.sortingBins.map((s) => [s.id, s.bucket])
            )
          : {}
      );
      setSortVerified(nextFlags.sortingSolved);
      setFlippedCards({});
      setMasteredCards(
        nextFlags.flashcardsSolved
          ? Object.fromEntries(freshSuite.flashcards.map((f) => [f.id, true]))
          : {}
      );
      setDragItems(freshSuite.dragDropSteps);
      setDragError(null);
      setBoardDragSolved(nextFlags.dragDropSolved);
      return;
    }

    if (prevSavedRef.current !== savedInteractive) {
      prevSavedRef.current = savedInteractive;
      setFlags(readFlagsFromSaved(savedInteractive));
    }
  }, [course, savedInteractive]);

  const persistFlags = (patch: Partial<SolvedFlags>) => {
    const merged: SolvedFlags = { ...flags, ...patch };
    setFlags(merged);
    const coreDone =
      merged.quizChecked && merged.dragDropSolved && merged.scenarioSolved;
    onUpdateInteractive({
      courseId: course.id,
      quizChecked: merged.quizChecked,
      dragDropSolved: merged.dragDropSolved,
      scenarioSolved: merged.scenarioSolved,
      matchingSolved: merged.matchingSolved,
      mythFactSolved: merged.mythFactSolved,
      fillBlankSolved: merged.fillBlankSolved,
      flashcardsSolved: merged.flashcardsSolved,
      sortingSolved: merged.sortingSolved,
      completedAt: coreDone
        ? savedInteractive?.completedAt ??
          new Date().toLocaleDateString('bn-BD', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
          })
        : undefined
    });
  };

  const handleGenerateNewVariation = () => {
    const nextSeed = variationSeed + 1;
    const nextSuite = buildInteractiveLearningSuite(course, nextSeed);
    setVariationSeed(nextSeed);

    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedIds([]);
    setMatchHint(null);

    setMythAnswers({});

    setSlotValues(nextSuite.fillBlank.blanks.map(() => null));
    setActiveSlot(0);
    setFillVerified(false);

    setSortAssignments({});
    setSortVerified(false);

    setFlippedCards({});
    setMasteredCards({});

    setDragItems(nextSuite.dragDropSteps);
    setDragError(null);
    setBoardDragSolved(false);

    setQuizIdx((idx) => (idx + 1) % nextSuite.microQuizzes.length);
    setQuizChoice(null);
    setScenarioIdx((idx) => (idx + 1) % nextSuite.scenarios.length);
    setScenarioChoice(null);
  };

  // Matching handler (supports picking left then right, or right then left)
  const evaluateMatchAttempt = (leftId: string | null, rightId: string | null) => {
    if (!leftId || !rightId) return;
    if (leftId === rightId) {
      const nextMatched = matchedIds.includes(leftId)
        ? matchedIds
        : [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchHint(null);
      if (nextMatched.length === suite.matchingPairs.leftItems.length) {
        persistFlags({ matchingSolved: true });
      }
    } else {
      setMatchHint(
        'এটি সঠিক জোড়া নয় — বাম পাশের ধারণা এবং ডান পাশের ব্যাখ্যাটি ভালোভাবে পড়ে আবার চেষ্টা করুন।'
      );
      setSelectedLeftId(null);
      setSelectedRightId(null);
    }
  };

  const handlePickLeft = (id: string) => {
    if (matchedIds.includes(id)) return;
    setMatchHint(null);
    if (selectedRightId) {
      evaluateMatchAttempt(id, selectedRightId);
    } else {
      setSelectedLeftId((prev) => (prev === id ? null : id));
    }
  };

  const handlePickRight = (id: string) => {
    if (matchedIds.includes(id)) return;
    setMatchHint(null);
    if (selectedLeftId) {
      evaluateMatchAttempt(selectedLeftId, id);
    } else {
      setSelectedRightId((prev) => (prev === id ? null : id));
    }
  };

  // Fill in the blank handlers
  const handlePickBankWord = (word: string) => {
    if (slotValues.includes(word)) return;
    const nextSlots = [...slotValues];
    let targetIdx = activeSlot;
    if (
      targetIdx < 0 ||
      targetIdx >= nextSlots.length ||
      nextSlots[targetIdx] !== null
    ) {
      targetIdx = nextSlots.findIndex((v) => v === null);
    }
    if (targetIdx === -1) return;
    nextSlots[targetIdx] = word;
    setSlotValues(nextSlots);
    setFillVerified(false);

    const nextEmpty = nextSlots.findIndex((v) => v === null);
    setActiveSlot(nextEmpty === -1 ? targetIdx : nextEmpty);
  };

  const handleSlotClick = (idx: number) => {
    if (slotValues[idx] !== null) {
      const nextSlots = [...slotValues];
      nextSlots[idx] = null;
      setSlotValues(nextSlots);
      setFillVerified(false);
    }
    setActiveSlot(idx);
  };

  const handleVerifyFillBlank = () => {
    setFillVerified(true);
    const allMatch = suite.fillBlank.blanks.every(
      (expected, idx) => slotValues[idx] === expected
    );
    if (allMatch) {
      persistFlags({ fillBlankSolved: true });
    }
  };

  // Drag & Drop handlers
  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= dragItems.length || fromIdx === toIdx) return;
    const next = [...dragItems];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDragItems(next);
    setDragError(null);
  };

  const verifyDragDropOrder = () => {
    const isCorrect = dragItems.every(
      (item, idx) => item.correctOrder === idx + 1
    );
    if (isCorrect) {
      setBoardDragSolved(true);
      setDragError(null);
      persistFlags({ dragDropSolved: true });
    } else {
      setDragError(
        'ক্রমটি এখনো পুরোপুরি মেলেনি — ধাপ ১ (ভিত্তি) → ধাপ ২ → ধাপ ৩ → ধাপ ৪ (মূল্যায়ন) ক্রমানুসারে সাজিয়ে আবার যাচাই করুন।'
      );
    }
  };

  // Summary counts
  const coreDoneCount =
    (flags.quizChecked ? 1 : 0) +
    (flags.dragDropSolved ? 1 : 0) +
    (flags.scenarioSolved ? 1 : 0);

  const scenarioQuizDone = flags.quizChecked && flags.scenarioSolved;
  const totalActivityDoneCount =
    (flags.matchingSolved ? 1 : 0) +
    (flags.mythFactSolved ? 1 : 0) +
    (flags.fillBlankSolved ? 1 : 0) +
    (flags.sortingSolved ? 1 : 0) +
    (flags.flashcardsSolved ? 1 : 0) +
    (flags.dragDropSolved ? 1 : 0) +
    (scenarioQuizDone ? 1 : 0);

  const xpPoints = totalActivityDoneCount * 25;

  const filterTabs: {
    id: ActivityFilter;
    label: string;
    done?: boolean;
  }[] = [
    { id: 'all', label: 'সবগুলো (৭টি)' },
    { id: 'matching', label: 'জোড়া মেলানো', done: flags.matchingSolved },
    { id: 'myth-fact', label: 'মিথ বনাম সত্য', done: flags.mythFactSolved },
    { id: 'fill-blank', label: 'শূন্যস্থান পূরণ', done: flags.fillBlankSolved },
    { id: 'sorting', label: 'সঠিক ঝুড়ি বাছাই', done: flags.sortingSolved },
    {
      id: 'flashcards',
      label: 'ফ্লিপ ফ্ল্যাশকার্ড',
      done: flags.flashcardsSolved
    },
    { id: 'drag-drop', label: 'ধাপ বিন্যাস', done: flags.dragDropSolved },
    { id: 'scenario-quiz', label: 'সিনারিও ও কুইজ', done: scenarioQuizDone }
  ];

  const showSection = (id: Exclude<ActivityFilter, 'all'>) =>
    activeFilter === 'all' || activeFilter === id;

  const activeQuiz =
    suite.microQuizzes[quizIdx % suite.microQuizzes.length] ??
    suite.microQuizzes[0];
  const activeScenario =
    suite.scenarios[scenarioIdx % suite.scenarios.length] ?? suite.scenarios[0];

  const allSlotsFilled = slotValues.every((v) => v !== null);
  const fillAllCorrect =
    fillVerified &&
    suite.fillBlank.blanks.every((b, idx) => slotValues[idx] === b);

  const allSortAssigned =
    Object.keys(sortAssignments).length === suite.sortingBins.length;
  const sortAllCorrect =
    sortVerified &&
    suite.sortingBins.every((s) => sortAssignments[s.id] === s.bucket);

  const masteredCount = suite.flashcards.filter(
    (f) => masteredCards[f.id]
  ).length;
  const mythCorrectCount = suite.mythVsFact.filter(
    (m) => mythAnswers[m.id] === m.isFact
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Interactive Learning Lab Header */}
      <div className="glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                ধাপ ০৩ · Interactive Learning Lab (৭টি ভিন্ন ধারার মজাদার অনুশীলন)
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#132219]">
              সক্রিয় অনুশীলন, গেমিফাইড চ্যালেঞ্জ ও শ্রেণিকক্ষ সিদ্ধান্ত ল্যাব
            </h2>
            <p className="text-sm text-[#3F5247]">
              জোড়া মেলানো, মিথ বনাম সত্য, শূন্যস্থান পূরণ, ঝুড়ি বাছাই, ফ্ল্যাশকার্ড, Drag & Drop এবং বাস্তব সিনারিও অনুশীলনের মাধ্যমে আপনার দক্ষতা ঝালিয়ে নিন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="glass-well px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-mono tabular-nums font-bold text-[#15803D]">
              <Trophy className="w-4 h-4 text-[#B45309] shrink-0" />
              <span>
                {toBengaliDigits(totalActivityDoneCount)}/৭ সম্পন্ন ·{' '}
                {toBengaliDigits(xpPoints)} XP
              </span>
            </div>

            <button
              type="button"
              onClick={handleGenerateNewVariation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#15803D]" />
              <span>নতুন ভ্যারিয়েশন</span>
            </button>

            {coreDoneCount === 3 && (
              <button
                type="button"
                onClick={onNextStep}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ধাপ ০৪: Assignment</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Core Step-Unlock Status Bar + Filter Navigation */}
        <div className="flex flex-col gap-3 pt-2 border-t border-white/70">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#3F5247]">
            <span>
              ধাপ ০৪ আনলকের মূল শর্ত (৩টির মধ্যে{' '}
              <strong className="font-mono tabular-nums text-[#15803D]">
                {toBengaliDigits(coreDoneCount)}/৩
              </strong>{' '}
              সম্পন্ন): ধাপ বিন্যাস, মাইক্রো-কুইজ ও সিনারিও
            </span>
            <span className="font-mono tabular-nums text-[11px] font-semibold text-[#15803D]">
              চ্যালেঞ্জ ভ্যারিয়েশন #{toBengaliDigits(variationSeed + 1)}
            </span>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5 p-1.5 glass-well rounded-xl"
            role="tablist"
            aria-label="ইন্টারঅ্যাক্টিভ কার্যক্রম ফিল্টার"
          >
            {filterTabs.map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white/95 text-[#132219] font-semibold shadow-sm border border-white'
                      : 'text-[#3F5247] hover:text-[#132219] hover:bg-white/45 font-medium'
                  }`}
                >
                  {tab.done && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Activity 1: Concept Matching Pairs */}
      {showSection('matching') && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <Link2 className="w-4 h-4" />
                <span>গেম ০১ · ধারণা ও ব্যাখ্যার জোড়া মেলানো (Matching Pairs)</span>
              </div>
              <h3 className="text-base font-bold text-[#132219]">
                বাম পাশের মূল ধারণার সাথে ডান পাশের সঠিক পেডাগজিক্যাল ব্যাখ্যা মিলিয়ে নিন
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tabular-nums font-semibold text-[#15803D] glass-well px-3 py-1.5 rounded-lg">
                {toBengaliDigits(matchedIds.length)}/
                {toBengaliDigits(suite.matchingPairs.leftItems.length)} জোড়া
              </span>
              {flags.matchingSolved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>সম্পন্ন</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold text-[#3F5247] uppercase tracking-wide">
                মূল ধারণা / মডেল
              </div>
              {suite.matchingPairs.leftItems.map((item) => {
                const isMatched = matchedIds.includes(item.id);
                const isSelected = selectedLeftId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => handlePickLeft(item.id)}
                    className={`w-full text-left p-3.5 rounded-xl text-sm transition-all flex items-center justify-between gap-2 ${
                      isMatched
                        ? 'bg-[#DCFCE7]/80 border border-[#15803D]/40 text-[#14532D] font-semibold'
                        : isSelected
                          ? 'bg-white ring-2 ring-[#15803D] text-[#132219] font-semibold shadow-sm cursor-pointer'
                          : 'glass-card-3d text-[#132219] hover:bg-white/85 cursor-pointer'
                    }`}
                  >
                    <span>{item.text}</span>
                    {isMatched && (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold text-[#3F5247] uppercase tracking-wide">
                শ্রেণিকক্ষ প্রয়োগ ও অর্থ
              </div>
              {suite.matchingPairs.rightItems.map((item) => {
                const isMatched = matchedIds.includes(item.id);
                const isSelected = selectedRightId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => handlePickRight(item.id)}
                    className={`w-full text-left p-3.5 rounded-xl text-xs sm:text-sm transition-all flex items-center justify-between gap-2 ${
                      isMatched
                        ? 'bg-[#DCFCE7]/80 border border-[#15803D]/40 text-[#14532D] font-semibold'
                        : isSelected
                          ? 'bg-white ring-2 ring-[#15803D] text-[#132219] font-semibold shadow-sm cursor-pointer'
                          : 'glass-well text-[#2C3E33] hover:bg-white/80 cursor-pointer'
                    }`}
                  >
                    <span>{item.text}</span>
                    {isMatched && (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {matchHint && (
            <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex items-center justify-between gap-2">
              <span>{matchHint}</span>
              <button
                type="button"
                onClick={() => setMatchHint(null)}
                className="text-xs font-semibold underline shrink-0 cursor-pointer"
              >
                ঠিক আছে
              </button>
            </div>
          )}

          {matchedIds.length === suite.matchingPairs.leftItems.length && (
            <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs font-medium text-[#14532D] flex items-center justify-between gap-2">
              <span>অসাধারণ! সবগুলো ধারণা ও ব্যাখ্যা সঠিকভাবে মিলেছে।</span>
              <button
                type="button"
                onClick={() => {
                  setMatchedIds([]);
                  setSelectedLeftId(null);
                  setSelectedRightId(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>আবার খেলুন</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Activity 2: Myth vs Fact Rapid Cards */}
      {showSection('myth-fact') && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <ShieldAlert className="w-4 h-4" />
                <span>গেম ০২ · মিথ বনাম বাস্তব সত্য (Myth vs. Fact)</span>
              </div>
              <h3 className="text-base font-bold text-[#132219]">
                শিক্ষণ সংক্রান্ত প্রতিটি বিবৃতি পড়ে নির্ণয় করুন এটি প্রচলিত ভুল ধারণা নাকি প্রমাণভিত্তিক সত্য
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tabular-nums font-semibold text-[#15803D] glass-well px-3 py-1.5 rounded-lg">
                {toBengaliDigits(mythCorrectCount)}/
                {toBengaliDigits(suite.mythVsFact.length)} সঠিক
              </span>
              {flags.mythFactSolved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>সম্পন্ন</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suite.mythVsFact.map((card, idx) => {
              const userChoice = mythAnswers[card.id];
              const hasAnswered = userChoice !== undefined;
              const isRight = hasAnswered && userChoice === card.isFact;

              return (
                <div
                  key={card.id}
                  className={`rounded-2xl p-4 space-y-3 transition-all ${
                    hasAnswered
                      ? isRight
                        ? 'bg-[#DCFCE7]/55 border border-[#15803D]/35'
                        : 'bg-[#FEF2F2]/75 border border-[#FCA5A5]'
                      : 'glass-card-3d'
                  }`}
                >
                  <div className="text-xs font-mono font-bold text-[#15803D]">
                    বিবৃতি ০{toBengaliDigits(idx + 1)}
                  </div>
                  <p className="text-sm font-semibold text-[#132219] leading-relaxed">
                    {card.statement}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...mythAnswers, [card.id]: true };
                        setMythAnswers(next);
                        if (
                          suite.mythVsFact.every((m) => next[m.id] === m.isFact)
                        ) {
                          persistFlags({ mythFactSolved: true });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        userChoice === true
                          ? card.isFact
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#DC2626] text-white'
                          : 'btn-3d-glass text-[#132219]'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>বাস্তব সত্য (Fact)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...mythAnswers, [card.id]: false };
                        setMythAnswers(next);
                        if (
                          suite.mythVsFact.every((m) => next[m.id] === m.isFact)
                        ) {
                          persistFlags({ mythFactSolved: true });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        userChoice === false
                          ? !card.isFact
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#DC2626] text-white'
                          : 'btn-3d-glass text-[#132219]'
                      }`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      <span>ভুল ধারণা (Myth)</span>
                    </button>
                  </div>

                  {hasAnswered && (
                    <div
                      className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                        isRight
                          ? 'bg-white/80 text-[#14532D]'
                          : 'bg-white/90 text-[#991B1B]'
                      }`}
                    >
                      {isRight
                        ? card.explanation
                        : 'আরেকবার ভেবে অন্য বিকল্পটি যাচাই করুন!'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Activity 3: Word-Bank Fill in the Blank */}
      {showSection('fill-blank') && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <Puzzle className="w-4 h-4" />
                <span>গেম ০৩ · শব্দভান্ডার থেকে শূন্যস্থান পূরণ (Cloze Builder)</span>
              </div>
              <h3 className="text-base font-bold text-[#132219]">
                {suite.fillBlank.title}
              </h3>
            </div>
            {flags.fillBlankSolved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4" />
                <span>সম্পন্ন</span>
              </span>
            )}
          </div>

          <div className="p-4 sm:p-5 rounded-2xl glass-well text-sm sm:text-base leading-loose text-[#132219]">
            {suite.fillBlank.segments.map((segment, idx) => {
              const hasBlankAfter = idx < suite.fillBlank.blanks.length;
              const filledWord = hasBlankAfter ? slotValues[idx] : null;
              const expectedWord = hasBlankAfter
                ? suite.fillBlank.blanks[idx]
                : '';
              const isSlotActive = hasBlankAfter && activeSlot === idx;
              const slotCorrect = fillVerified && filledWord === expectedWord;
              const slotWrong = fillVerified && filledWord !== expectedWord;

              return (
                <React.Fragment key={idx}>
                  <span>{segment}</span>
                  {hasBlankAfter && (
                    <button
                      type="button"
                      onClick={() => handleSlotClick(idx)}
                      className={`inline-flex items-center justify-center mx-1 px-3 py-1 rounded-lg text-xs sm:text-sm font-bold align-baseline transition-all cursor-pointer ${
                        slotCorrect
                          ? 'bg-[#DCFCE7] border border-[#15803D] text-[#14532D]'
                          : slotWrong
                            ? 'bg-[#FEF2F2] border border-[#DC2626] text-[#991B1B]'
                            : filledWord
                              ? 'bg-white border border-[#15803D] text-[#15803D] shadow-sm'
                              : isSlotActive
                                ? 'bg-white/90 border-2 border-dashed border-[#15803D] text-[#15803D]'
                                : 'bg-white/60 border border-dashed border-[#3F5247]/45 text-[#3F5247]'
                      }`}
                    >
                      {filledWord ??
                        `[ শূন্যস্থান ${toBengaliDigits(idx + 1)} ]`}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#3F5247]">
              সঠিক শব্দ কার্ডে ক্লিক করে শূন্যস্থানে বসান (সরানোর জন্য বসা শব্দে ক্লিক করুন):
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {suite.fillBlank.wordBank.map((word) => {
                const isUsed = slotValues.includes(word);
                return (
                  <button
                    key={word}
                    type="button"
                    disabled={isUsed}
                    onClick={() => handlePickBankWord(word)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isUsed
                        ? 'bg-white/35 text-[#3F5247]/45 border border-white/40 cursor-not-allowed'
                        : 'btn-3d-glass text-[#132219] hover:border-[#15803D]/50 cursor-pointer'
                    }`}
                  >
                    {word}
                  </button>
                );
              })}
            </div>
          </div>

          {fillVerified && (
            <div
              className={`p-3.5 rounded-xl text-xs sm:text-sm leading-relaxed ${
                fillAllCorrect
                  ? 'bg-[#ECFDF5] border border-[#BBF7D0] text-[#14532D]'
                  : 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {fillAllCorrect ? (
                <>
                  <strong>সঠিক হয়েছে! </strong>
                  {suite.fillBlank.explanation}
                </>
              ) : (
                'লাল চিহ্নিত শূন্যস্থানে সঠিক শব্দটি বসান — ব্যবহৃত শব্দে ক্লিক করলে সেটি ব্যাংক-এ ফিরে যাবে।'
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSlotValues(suite.fillBlank.blanks.map(() => null));
                setActiveSlot(0);
                setFillVerified(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#3F5247] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>রিসেট</span>
            </button>
            <button
              type="button"
              disabled={!allSlotsFilled}
              onClick={handleVerifyFillBlank}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-3d-emerald disabled:opacity-45 disabled:cursor-not-allowed rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>শূন্যস্থান যাচাই করুন</span>
            </button>
          </div>
        </div>
      )}

      {/* Activity 4: Effective vs Avoid Sorting Bins */}
      {showSection('sorting') && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <Layers className="w-4 h-4" />
                <span>গেম ০৪ · কার্যকর কৌশল বনাম বর্জনীয় অভ্যাস বাছাই</span>
              </div>
              <h3 className="text-base font-bold text-[#132219]">
                নিচের প্রতিটি শ্রেণিকক্ষ অনুশীলনকে “কার্যকর কৌশল” অথবা “বর্জনীয় অভ্যাস” ঝুড়িতে শ্রেণিবিন্যাস করুন
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tabular-nums font-semibold text-[#15803D] glass-well px-3 py-1.5 rounded-lg">
                {toBengaliDigits(Object.keys(sortAssignments).length)}/
                {toBengaliDigits(suite.sortingBins.length)} বাছাইকৃত
              </span>
              {flags.sortingSolved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>সম্পন্ন</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {suite.sortingBins.map((item) => {
              const chosen = sortAssignments[item.id];
              const isCorrect = sortVerified && chosen === item.bucket;
              const isWrong = sortVerified && chosen !== item.bucket;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-4 space-y-3 transition-all ${
                    isCorrect
                      ? 'bg-[#DCFCE7]/55 border border-[#15803D]/35'
                      : isWrong
                        ? 'bg-[#FEF2F2]/75 border border-[#FCA5A5]'
                        : 'glass-card-3d'
                  }`}
                >
                  <p className="text-sm font-medium text-[#132219] leading-relaxed">
                    {item.text}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSortAssignments((prev) => ({
                          ...prev,
                          [item.id]: 'effective'
                        }));
                        setSortVerified(false);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        chosen === 'effective'
                          ? 'bg-[#15803D] text-white shadow-sm'
                          : 'btn-3d-glass text-[#132219]'
                      }`}
                    >
                      কার্যকর কৌশল ✓
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSortAssignments((prev) => ({
                          ...prev,
                          [item.id]: 'avoid'
                        }));
                        setSortVerified(false);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        chosen === 'avoid'
                          ? 'bg-[#B45309] text-white shadow-sm'
                          : 'btn-3d-glass text-[#132219]'
                      }`}
                    >
                      বর্জনীয় অভ্যাস ✕
                    </button>
                  </div>

                  {sortVerified && (
                    <div
                      className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                        isCorrect
                          ? 'bg-white/80 text-[#14532D]'
                          : 'bg-white/90 text-[#991B1B]'
                      }`}
                    >
                      {isCorrect
                        ? item.reason
                        : 'এই অভ্যাসটির ঝুড়ি পুনরায় বিবেচনা করুন।'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {sortVerified && !sortAllCorrect ? (
              <span className="text-xs font-medium text-[#B91C1C]">
                লাল চিহ্নিত কার্ডগুলোর ঝুড়ি পরিবর্তন করে আবার যাচাই করুন।
              </span>
            ) : sortAllCorrect ? (
              <span className="text-xs font-semibold text-[#15803D]">
                চমৎকার! সবগুলো কার্যকর কৌশল ও বর্জনীয় অভ্যাস সঠিকভাবে আলাদা করা হয়েছে।
              </span>
            ) : (
              <span className="text-xs text-[#3F5247]">
                সবগুলো কার্ড বাছাই করে যাচাই বোতামে ক্লিক করুন।
              </span>
            )}

            <button
              type="button"
              disabled={!allSortAssigned}
              onClick={() => {
                setSortVerified(true);
                const ok = suite.sortingBins.every(
                  (s) => sortAssignments[s.id] === s.bucket
                );
                if (ok) {
                  persistFlags({ sortingSolved: true });
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-3d-emerald disabled:opacity-45 disabled:cursor-not-allowed rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>ঝুড়ি বাছাই যাচাই করুন</span>
            </button>
          </div>
        </div>
      )}

      {/* Activity 5: Interactive Flip Flashcards */}
      {showSection('flashcards') && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <BookOpenCheck className="w-4 h-4" />
                <span>গেম ০৫ · ফ্লিপ ফ্ল্যাশকার্ড (Active Recall Cards)</span>
              </div>
              <h3 className="text-base font-bold text-[#132219]">
                প্রতিটি কার্ড উল্টে উত্তর ও বাস্তব সমাধান যাচাই করুন এবং “বুঝেছি” চিহ্নিত করুন
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tabular-nums font-semibold text-[#15803D] glass-well px-3 py-1.5 rounded-lg">
                {toBengaliDigits(masteredCount)}/
                {toBengaliDigits(suite.flashcards.length)} আয়ত্ত
              </span>
              {flags.flashcardsSolved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>সম্পন্ন</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suite.flashcards.map((card) => {
              const isFlipped = Boolean(flippedCards[card.id]);
              const isMastered = Boolean(masteredCards[card.id]);

              return (
                <div
                  key={card.id}
                  className={`rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all min-h-[190px] ${
                    isFlipped
                      ? 'bg-[#ECFDF5]/90 border border-[#15803D]/40 shadow-sm'
                      : 'glass-card-3d'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-white text-[11px] font-bold text-[#15803D]">
                        {card.tag}
                      </span>
                      <span className="text-[11px] font-semibold text-[#3F5247]">
                        {isFlipped ? 'উত্তর ও মূল কৌশল' : 'প্রশ্ন / দৃশ্যপট'}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-[#132219]">
                      {card.frontTitle}
                    </div>

                    <p className="text-xs sm:text-sm text-[#2C3E33] leading-relaxed">
                      {isFlipped ? card.backAnswer : card.frontPrompt}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/60">
                    <button
                      type="button"
                      onClick={() =>
                        setFlippedCards((prev) => ({
                          ...prev,
                          [card.id]: !prev[card.id]
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#15803D]" />
                      <span>{isFlipped ? 'প্রশ্ন দেখুন' : 'উত্তর উল্টে দেখুন'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const nextMastered = {
                          ...masteredCards,
                          [card.id]: !isMastered
                        };
                        setMasteredCards(nextMastered);
                        if (
                          suite.flashcards.every((f) => nextMastered[f.id])
                        ) {
                          persistFlags({ flashcardsSolved: true });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        isMastered
                          ? 'bg-[#15803D] text-white'
                          : 'btn-3d-glass text-[#15803D]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isMastered ? 'আয়ত্ত হয়েছে' : 'বুঝেছি ✓'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Activity 6: HTML5 Drag & Drop + Accessible Reorder */}
      {showSection('drag-drop') && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <Layers className="w-4 h-4" />
                <span>কার্যক্রম ০৬ · Drag & Drop (পাঠদান ধাপ বিন্যাস)</span>
              </div>
              <h3 className="text-base font-bold text-[#132219] mt-1">
                {suite.dragDropTitle}
              </h3>
            </div>
            {(boardDragSolved || flags.dragDropSolved) && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4" />
                <span>সঠিক বিন্যাস</span>
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {dragItems.map((item, idx) => (
              <div
                key={item.id}
                draggable={!boardDragSolved}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && !boardDragSolved) {
                    moveItem(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-xl transition-all ${
                  boardDragSolved
                    ? 'bg-[#DCFCE7]/75 border border-[#15803D]/35'
                    : 'glass-card-3d cursor-grab active:cursor-grabbing'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <GripVertical className="w-4 h-4 text-[#3F5247] shrink-0" />
                  <span className="w-6 h-6 rounded-lg bg-[#15803D] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {toBengaliDigits(idx + 1)}
                  </span>
                  <span className="text-sm font-medium text-[#132219]">
                    {item.label}
                  </span>
                </div>

                {!boardDragSolved && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      aria-label="উপরে সরান"
                      className="w-8 h-8 rounded-lg btn-3d-glass flex items-center justify-center text-[#132219] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === dragItems.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      aria-label="নিচে সরান"
                      className="w-8 h-8 rounded-lg btn-3d-glass flex items-center justify-center text-[#132219] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {dragError && (
            <div className="p-3 rounded-xl bg-[#FEF2F2]/90 border border-[#FECACA] text-xs text-[#B91C1C]">
              {dragError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            {boardDragSolved ? (
              <button
                type="button"
                onClick={() => {
                  setDragItems(suite.dragDropSteps);
                  setBoardDragSolved(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#15803D]" />
                <span>পুনরায় সাজান</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={verifyDragDropOrder}
                className="px-4 py-2 text-xs font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                বিন্যাস যাচাই করুন
              </button>
            )}
          </div>
        </div>
      )}

      {/* Activity 7: Multi-Variation Micro-Quiz & Scenario-Based Classroom Activity */}
      {showSection('scenario-quiz') && (
        <div className="space-y-6">
          {/* Quick Concept Quiz with Cycling Variations */}
          <div className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <HelpCircle className="w-4 h-4" />
                <span>কার্যক্রম ০৭ক · তাৎক্ষণিক কনসেপ্ট কুইজ</span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setQuizIdx(
                      (prev) => (prev + 1) % suite.microQuizzes.length
                    );
                    setQuizChoice(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>
                    অন্য কুইজ দেখুন ({toBengaliDigits(quizIdx + 1)}/
                    {toBengaliDigits(suite.microQuizzes.length)})
                  </span>
                </button>
                {flags.quizChecked && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>সম্পন্ন</span>
                  </span>
                )}
              </div>
            </div>

            <h3 className="text-base font-bold text-[#132219]">
              {activeQuiz.question}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activeQuiz.options.map((opt, idx) => {
                const isSelected = quizChoice === idx;
                const isCorrect = activeQuiz.correctIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setQuizChoice(idx);
                      if (isCorrect) {
                        persistFlags({ quizChecked: true });
                      }
                    }}
                    className={`text-left p-3.5 rounded-xl text-sm transition-all cursor-pointer ${
                      isSelected
                        ? isCorrect
                          ? 'bg-[#DCFCE7]/85 border border-[#15803D] text-[#132219] font-semibold'
                          : 'bg-[#FEF2F2]/90 border border-[#DC2626] text-[#991B1B]'
                        : 'glass-well text-[#2C3E33] hover:bg-white/75'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {quizChoice !== null && (
              <div className="p-3.5 rounded-xl glass-well text-xs sm:text-sm text-[#2C3E33] leading-relaxed">
                <strong className="text-[#15803D]">ব্যাখ্যা: </strong>
                {activeQuiz.explanation}
              </div>
            )}
          </div>

          {/* Scenario-Based Classroom Activity with Cycling Variations */}
          <div className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <Compass className="w-4 h-4" />
                <span>কার্যক্রম ০৭খ · Scenario-Based Classroom Activity</span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setScenarioIdx(
                      (prev) => (prev + 1) % suite.scenarios.length
                    );
                    setScenarioChoice(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>
                    অন্য সিনারিও অনুশীলন ({toBengaliDigits(scenarioIdx + 1)}/
                    {toBengaliDigits(suite.scenarios.length)})
                  </span>
                </button>
                {flags.scenarioSolved && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>সম্পন্ন</span>
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl glass-well space-y-1.5">
              <div className="text-xs font-semibold text-[#15803D]">
                {activeScenario.context}
              </div>
              <p className="text-sm font-bold text-[#132219] leading-relaxed">
                {activeScenario.challenge}
              </p>
            </div>

            <div className="space-y-2.5">
              {activeScenario.choices.map((ch, idx) => {
                const isSelected = scenarioChoice === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setScenarioChoice(idx);
                      if (ch.isBest) {
                        persistFlags({ scenarioSolved: true });
                      }
                    }}
                    className={`w-full text-left p-3.5 rounded-xl text-sm transition-all cursor-pointer ${
                      isSelected
                        ? ch.isBest
                          ? 'bg-[#DCFCE7]/85 border border-[#15803D] text-[#132219] font-semibold'
                          : 'bg-[#FEF2F2]/90 border border-[#DC2626] text-[#991B1B]'
                        : 'glass-well text-[#2C3E33] hover:bg-white/75'
                    }`}
                  >
                    {ch.text}
                  </button>
                );
              })}
            </div>

            {scenarioChoice !== null && (
              <div className="p-3.5 rounded-xl glass-well text-xs sm:text-sm text-[#2C3E33] leading-relaxed">
                <strong className="text-[#15803D]">পেডাগজিক্যাল ফিডব্যাক: </strong>
                {activeScenario.choices[scenarioChoice]?.feedback}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onNextStep}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ধাপ ০৪: Practical Assignment-এ যান</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
