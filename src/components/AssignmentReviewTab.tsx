import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  MessageSquare,
  RotateCcw,
  Search
} from 'lucide-react';
import {
  AssignmentReviewStatus,
  AssignmentSubmissionRecord
} from '../types/lms';
import { toBengaliDigits } from '../utils/lmsHelpers';

interface AssignmentReviewTabProps {
  submissions: AssignmentSubmissionRecord[];
  reviewerUid: string;
  reviewerName: string;
  onReviewSubmission: (params: {
    submissionId: string;
    status: 'approved' | 'needs_revision';
    mentorScore: number;
    mentorFeedback: string;
  }) => Promise<void>;
}

type StatusFilter = 'all' | AssignmentReviewStatus;

const ARTIFACT_LABELS: Record<AssignmentSubmissionRecord['artifactType'], string> = {
  'lesson-plan': 'Lesson Plan (পাঠ পরিকল্পনা)',
  worksheet: 'Worksheet (ওয়ার্কশিট)',
  'digital-content': 'Digital Content (ডিজিটাল কনটেন্ট)'
};

export const AssignmentReviewTab: React.FC<AssignmentReviewTabProps> = ({
  submissions,
  onReviewSubmission
}) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let needsRevision = 0;
    for (const s of submissions) {
      if (s.status === 'approved') approved += 1;
      else if (s.status === 'needs_revision') needsRevision += 1;
      else pending += 1;
    }
    return {
      total: submissions.length,
      pending,
      approved,
      needsRevision
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...submissions]
      .sort((a, b) => {
        const weight = (st: AssignmentReviewStatus) =>
          st === 'submitted' ? 0 : st === 'needs_revision' ? 1 : 2;
        const diff = weight(a.status) - weight(b.status);
        if (diff !== 0) return diff;
        return b.updatedAtMs - a.updatedAtMs;
      })
      .filter((item) => {
        if (filter !== 'all' && item.status !== filter) return false;
        if (!q) return true;
        return (
          item.userName.toLowerCase().includes(q) ||
          item.userEmail.toLowerCase().includes(q) ||
          item.courseTitle.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.schoolName.toLowerCase().includes(q)
        );
      });
  }, [submissions, filter, search]);

  const handleReviewAction = async (
    item: AssignmentSubmissionRecord,
    nextStatus: 'approved' | 'needs_revision'
  ) => {
    const rawScore = scores[item.id] ?? (item.mentorScore > 0 ? item.mentorScore : nextStatus === 'approved' ? 85 : 55);
    const boundedScore = Math.max(0, Math.min(100, Math.round(rawScore)));
    const comment = (
      feedbacks[item.id] ??
      item.mentorFeedback ??
      (nextStatus === 'approved'
        ? 'চমৎকার শ্রেণিকক্ষ পরিকল্পনা। শিখনফল ও মূল্যায়ন কৌশল সুস্পষ্ট।'
        : 'মূল কার্যক্রমের ধাপগুলো আরও সুনির্দিষ্ট করে পুনরায় জমা দিন।')
    ).trim();

    setBusyId(item.id);
    setActionMsg(null);
    try {
      await onReviewSubmission({
        submissionId: item.id,
        status: nextStatus,
        mentorScore: boundedScore,
        mentorFeedback: comment
      });
      setActionMsg({
        type: 'success',
        text: `${item.userName}-এর অ্যাসাইনমেন্ট (${nextStatus === 'approved' ? 'অনুমোদিত' : 'সংশোধন প্রয়োজন'}) সংরক্ষিত হয়েছে।`
      });
    } catch {
      setActionMsg({
        type: 'error',
        text: 'অ্যাসাইনমেন্ট মূল্যায়ন সংরক্ষণে ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card-3d rounded-2xl p-4">
          <div className="text-xs text-[#3F5247]">সর্বমোট অ্যাসাইনমেন্ট</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#132219] mt-1">
            {toBengaliDigits(counts.total)}টি
          </div>
        </div>
        <div className="glass-card-3d rounded-2xl p-4">
          <div className="text-xs text-[#3F5247]">মূল্যায়নের অপেক্ষায়</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
            {toBengaliDigits(counts.pending)}টি
          </div>
        </div>
        <div className="glass-card-3d rounded-2xl p-4">
          <div className="text-xs text-[#3F5247]">অনুমোদিত</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {toBengaliDigits(counts.approved)}টি
          </div>
        </div>
        <div className="glass-card-3d rounded-2xl p-4">
          <div className="text-xs text-[#3F5247]">সংশোধন প্রয়োজন</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">
            {toBengaliDigits(counts.needsRevision)}টি
          </div>
        </div>
      </div>

      {actionMsg && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            actionMsg.type === 'success'
              ? 'bg-[#ECF2ED]/90 border-[#15803D]/30 text-[#14532D]'
              : 'bg-[#FEF2F2]/90 border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {actionMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{actionMsg.text}</span>
        </div>
      )}

      {/* Filter & Search */}
      <div className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 glass-well rounded-xl">
            {(
              [
                { id: 'all', label: `সকল (${toBengaliDigits(counts.total)})` },
                { id: 'submitted', label: `অপেক্ষমাণ (${toBengaliDigits(counts.pending)})` },
                { id: 'approved', label: `অনুমোদিত (${toBengaliDigits(counts.approved)})` },
                { id: 'needs_revision', label: `সংশোধন (${toBengaliDigits(counts.needsRevision)})` }
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  filter === tab.id
                    ? 'btn-3d-glass text-[#132219] font-semibold'
                    : 'text-[#3F5247] hover:text-[#132219]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#3F5247] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="শিক্ষক, বিদ্যালয় বা কোর্স খুঁজুন..."
              className="pl-9 pr-3 py-2 text-xs glass-input rounded-xl text-[#132219] w-full sm:w-64"
            />
          </div>
        </div>

        {filteredSubmissions.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#3F5247] glass-well rounded-xl">
            এই ক্যাটাগরিতে এখনো কোনো Practical Assignment জমা পড়েনি।
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSubmissions.map((item) => {
              const isBusy = busyId === item.id;
              const currentScore =
                scores[item.id] ?? (item.mentorScore > 0 ? item.mentorScore : 85);
              const currentFeedback =
                feedbacks[item.id] ?? item.mentorFeedback ?? '';

              return (
                <div
                  key={item.id}
                  className="glass-well rounded-2xl p-5 space-y-4"
                >
                  {/* Top Info Row */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-white/75">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#132219]">
                          {item.userName}
                        </span>
                        <span className="text-[#3F5247]">{item.userEmail}</span>
                        {item.schoolName && (
                          <span className="text-[#15803D] font-medium">
                            · {item.schoolName}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#132219]">
                        {item.title}
                      </h3>
                      <div className="text-xs text-[#3F5247]">
                        কোর্স: <strong>{item.courseTitle}</strong> · ধরন:{' '}
                        {ARTIFACT_LABELS[item.artifactType]} · জমা:{' '}
                        {item.submittedAt}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {item.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DCFCE7] text-xs font-bold text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            অনুমোদিত ({toBengaliDigits(item.mentorScore)}/১০০)
                          </span>
                        </span>
                      ) : item.status === 'needs_revision' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF2F2] text-xs font-bold text-[#B91C1C]">
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            সংশোধন প্রয়োজন ({toBengaliDigits(item.mentorScore)}/১০০)
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-xs font-bold text-[#B45309]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>মূল্যায়নের অপেক্ষায়</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Submitted Artifact Content */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-white/60 space-y-1">
                      <div className="font-semibold text-[#15803D]">
                        শ্রেণি ও শিখনফল
                      </div>
                      <div className="text-[#132219] font-medium">
                        {item.gradeAndDuration}
                      </div>
                      <p className="text-[#2C3E33] leading-relaxed">
                        {item.learningObjective}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/60 space-y-1">
                      <div className="font-semibold text-[#15803D]">
                        মূল্যায়ন কৌশল ও সংযুক্তি
                      </div>
                      <p className="text-[#2C3E33] leading-relaxed">
                        {item.assessmentMethod}
                      </p>
                      {item.attachmentName && (
                        <div className="text-[#132219] font-mono pt-1">
                          সংযুক্তি: {item.attachmentName}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/60 text-xs space-y-1">
                    <div className="font-semibold text-[#15803D]">
                      কার্যক্রম ও শ্রেণিকক্ষ উপকরণ পরিকল্পনা
                    </div>
                    <p className="text-[#132219] whitespace-pre-line leading-relaxed">
                      {item.activitiesAndMaterials}
                    </p>
                  </div>

                  {/* Mentor Review Controls */}
                  <div className="pt-2 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-2 space-y-1">
                      <label className="block text-[11px] font-semibold text-[#3F5247]">
                        নম্বর (০–১০০)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={currentScore}
                        onChange={(e) =>
                          setScores((prev) => ({
                            ...prev,
                            [item.id]: Number(e.target.value)
                          }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono glass-input rounded-xl text-[#132219]"
                      />
                    </div>

                    <div className="lg:col-span-6 space-y-1">
                      <label className="block text-[11px] font-semibold text-[#3F5247]">
                        মেন্টরের দিকনির্দেশনামূলক মন্তব্য
                      </label>
                      <div className="relative">
                        <MessageSquare className="w-3.5 h-3.5 text-[#3F5247] absolute left-3 top-2.5 pointer-events-none" />
                        <input
                          type="text"
                          value={currentFeedback}
                          onChange={(e) =>
                            setFeedbacks((prev) => ({
                              ...prev,
                              [item.id]: e.target.value
                            }))
                          }
                          placeholder="শিক্ষকের জন্য গঠনমূলক মতামত লিখুন..."
                          className="w-full pl-8 pr-3 py-2 text-xs glass-input rounded-xl text-[#132219]"
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReviewAction(item, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-3d-emerald rounded-xl cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileCheck2 className="w-3.5 h-3.5" />
                        )}
                        <span>অনুমোদন করুন</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReviewAction(item, 'needs_revision')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl cursor-pointer disabled:opacity-60"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>সংশোধনের নির্দেশ</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
