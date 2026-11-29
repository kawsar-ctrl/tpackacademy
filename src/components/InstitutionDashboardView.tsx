import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Award,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserCheck,
  UserX,
  Users
} from 'lucide-react';
import {
  InstitutionMemberRecord,
  InstitutionRecord
} from '../types/lms';
import { toBengaliDigits } from '../utils/lmsHelpers';

interface InstitutionDashboardViewProps {
  authUser: User;
  learnerName: string;
  designation: string;
  schoolName: string;
  institution: InstitutionRecord | null;
  members: InstitutionMemberRecord[];
  memberMetricsSummary: {
    completedLessonsCount: number;
    totalStudyMinutes: number;
    passedQuizzesCount: number;
    avgQuizPercentage: number;
    certificatesCount: number;
  };
  onCreateInstitution: (payload: {
    name: string;
    eiinOrCode: string;
    district: string;
    headTeacherName: string;
    designation: string;
  }) => Promise<void>;
  onJoinInstitution: (joinCode: string) => Promise<boolean>;
  onToggleMemberSeat: (
    memberUid: string,
    nextSeatStatus: 'active' | 'revoked'
  ) => Promise<void>;
}

export const InstitutionDashboardView: React.FC<
  InstitutionDashboardViewProps
> = ({
  authUser,
  learnerName,
  designation,
  schoolName,
  institution,
  members,
  memberMetricsSummary,
  onCreateInstitution,
  onJoinInstitution,
  onToggleMemberSeat
}) => {
  const [instName, setInstName] = useState(schoolName || '');
  const [eiinOrCode, setEiinOrCode] = useState('');
  const [district, setDistrict] = useState('');
  const [headName, setHeadName] = useState(
    learnerName || authUser.displayName || ''
  );
  const [headDesig, setHeadDesig] = useState(designation || 'প্রধান শিক্ষক');

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isHeadTeacher = institution?.headTeacherUid === authUser.uid;

  const totals = useMemo(() => {
    const activeMembers = members.filter((m) => m.seatStatus === 'active');
    const totalLessons = members.reduce(
      (sum, m) => sum + (m.completedLessonsCount || 0),
      0
    );
    const totalMinutes = members.reduce(
      (sum, m) => sum + (m.totalStudyMinutes || 0),
      0
    );
    const totalCerts = members.reduce(
      (sum, m) => sum + (m.certificatesCount || 0),
      0
    );
    return {
      memberCount: members.length,
      activeCount: activeMembers.length,
      totalLessons,
      totalMinutes,
      totalCerts
    };
  }, [members]);

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) => {
        if (a.role === 'head_teacher' && b.role !== 'head_teacher') return -1;
        if (b.role === 'head_teacher' && a.role !== 'head_teacher') return 1;
        return b.completedLessonsCount - a.completedLessonsCount;
      }),
    [members]
  );

  const handleCopyJoinCode = () => {
    if (!institution?.joinCode) return;
    void navigator.clipboard.writeText(institution.joinCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!instName.trim() || !district.trim()) {
      setFeedback({
        type: 'error',
        text: 'অনুগ্রহ করে বিদ্যালয়ের নাম ও জেলা লিখুন।'
      });
      return;
    }
    setCreating(true);
    try {
      await onCreateInstitution({
        name: instName.trim(),
        eiinOrCode: eiinOrCode.trim(),
        district: district.trim(),
        headTeacherName: headName.trim() || authUser.displayName || 'প্রধান শিক্ষক',
        designation: headDesig.trim() || 'প্রধান শিক্ষক'
      });
      setFeedback({
        type: 'success',
        text: 'আপনার বিদ্যালয়ের ওয়ার্কস্পেস সফলভাবে তৈরি হয়েছে! সহকর্মীদের সাথে জয়েন কোড শেয়ার করুন।'
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'বিদ্যালয় ওয়ার্কস্পেস তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      });
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!joinCodeInput.trim()) {
      setFeedback({
        type: 'error',
        text: 'অনুগ্রহ করে প্রধান শিক্ষকের দেওয়া বিদ্যালয় কোড লিখুন।'
      });
      return;
    }
    setJoining(true);
    try {
      const ok = await onJoinInstitution(joinCodeInput.trim());
      if (!ok) {
        setFeedback({
          type: 'error',
          text: 'প্রদত্ত জয়েন কোডটি সঠিক নয় বা নিষ্ক্রিয় রয়েছে।'
        });
      } else {
        setJoinCodeInput('');
        setFeedback({
          type: 'success',
          text: 'আপনি সফলভাবে বিদ্যালয়ের ওয়ার্কস্পেসে যুক্ত হয়েছেন!'
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'বিদ্যালয়ে যুক্ত হতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      });
    } finally {
      setJoining(false);
    }
  };

  if (!institution) {
    return (
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="space-y-2 pb-6 border-b border-white/75">
          <div className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5">
            <Building2 className="w-4 h-4" />
            <span>TPACK Academy · স্কুল ও প্রতিষ্ঠান ড্যাশবোর্ড (B2B)</span>
          </div>
          <h1 className="text-3xl font-bold text-[#132219] tracking-tight">
            বিদ্যালয় ও প্রধান শিক্ষক পোর্টাল
          </h1>
          <p className="text-sm sm:text-base text-[#3F5247] max-w-3xl">
            প্রধান শিক্ষক হিসেবে নতুন বিদ্যালয় ওয়ার্কস্পেস তৈরি করে সব শিক্ষকের প্রশিক্ষণ অগ্রগতি দেখুন, অথবা বিদ্যালয়ের জয়েন কোড ব্যবহার করে আপনার প্রতিষ্ঠানে যুক্ত হোন।
          </p>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-4 rounded-xl border text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-[#ECF2ED]/90 border-[#15803D]/30 text-[#14532D]'
                : 'bg-[#FEF2F2]/90 border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Card 1: Create School Workspace */}
          <form
            onSubmit={handleCreateSubmit}
            className="glass-surface rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-white/75">
              <span className="glass-3d-icon-well w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-[#15803D]" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#132219]">
                  নতুন বিদ্যালয় ওয়ার্কস্পেস তৈরি করুন
                </h2>
                <p className="text-xs text-[#3F5247]">
                  প্রধান শিক্ষক / প্রতিষ্ঠান প্রধানের জন্য (সর্বোচ্চ ৩০টি ফ্রি/প্রো সিট)
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#3F5247]">
                  বিদ্যালয় / প্রতিষ্ঠানের নাম *
                </span>
                <input
                  type="text"
                  required
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  placeholder="যেমন: আদর্শ সরকারি উচ্চ বিদ্যালয়"
                  className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#3F5247]">
                    জেলা / উপজেলা *
                  </span>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="যেমন: ঢাকা"
                    className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#3F5247]">
                    EIIN / কোড (ঐচ্ছিক)
                  </span>
                  <input
                    type="text"
                    value={eiinOrCode}
                    onChange={(e) => setEiinOrCode(e.target.value)}
                    placeholder="যেমন: 108245"
                    className="w-full px-3.5 py-2.5 text-sm font-mono glass-input rounded-xl text-[#132219]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#3F5247]">
                    প্রধান শিক্ষকের নাম
                  </span>
                  <input
                    type="text"
                    value={headName}
                    onChange={(e) => setHeadName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#3F5247]">
                    পদবি
                  </span>
                  <input
                    type="text"
                    value={headDesig}
                    onChange={(e) => setHeadDesig(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm glass-input rounded-xl text-[#132219]"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold btn-3d-emerald rounded-xl min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Building2 className="w-4 h-4" />
              )}
              <span>বিদ্যালয় ওয়ার্কস্পেস তৈরি করুন</span>
            </button>
          </form>

          {/* Card 2: Join School by Code */}
          <form
            onSubmit={handleJoinSubmit}
            className="glass-surface rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-white/75">
              <span className="glass-3d-icon-well w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5 text-[#15803D]" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#132219]">
                  বিদ্যালয়ের জয়েন কোড দিয়ে যুক্ত হোন
                </h2>
                <p className="text-xs text-[#3F5247]">
                  বিদ্যালয়ের প্রধান শিক্ষকের কাছ থেকে প্রাপ্ত কোড লিখুন
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#3F5247]">
                  ইনভাইট কোড (Join Code) *
                </span>
                <input
                  type="text"
                  required
                  value={joinCodeInput}
                  onChange={(e) =>
                    setJoinCodeInput(e.target.value.toUpperCase())
                  }
                  placeholder="যেমন: TPACK-7X9B2M"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase glass-input rounded-xl text-[#132219]"
                />
              </label>
              <p className="text-xs text-[#3F5247] leading-relaxed">
                বিদ্যালয়ে যুক্ত হলে আপনার সম্পন্নকৃত মডিউল, কুইজের গড় এবং অর্জিত সনদ সংখ্যা প্রধান শিক্ষকের ড্যাশবোর্ডে সমন্বিত হবে। স্কুল প্রো লাইসেন্স থাকলে আপনি স্বয়ংক্রিয়ভাবে ফুল প্রো এক্সেস পাবেন।
              </p>
            </div>

            <div className="glass-well rounded-xl p-3.5 text-xs text-[#2C3E33] flex items-center justify-between">
              <span>আপনার বর্তমান প্রোফাইল অগ্রগতি:</span>
              <span className="font-mono font-semibold text-[#15803D]">
                {toBengaliDigits(memberMetricsSummary.completedLessonsCount)} পাঠ ·{' '}
                {toBengaliDigits(memberMetricsSummary.certificatesCount)} সনদ
              </span>
            </div>

            <button
              type="submit"
              disabled={joining}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold btn-3d-glass text-[#132219] ring-1 ring-[#15803D]/35 rounded-xl min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {joining ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4 text-[#15803D]" />
              )}
              <span>জয়েন কোড দিয়ে যুক্ত হোন</span>
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Join Code Card */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/75">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5">
            <Building2 className="w-4 h-4" />
            <span>
              {institution.district}
              {institution.eiinOrCode ? ` · EIIN: ${institution.eiinOrCode}` : ''} ·{' '}
              {isHeadTeacher ? 'প্রধান শিক্ষক ওয়ার্কস্পেস' : 'সংযুক্ত শিক্ষক'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#132219] tracking-tight">
            {institution.name}
          </h1>
          <p className="text-xs sm:text-sm text-[#3F5247]">
            প্রতিষ্ঠান প্রধান: <strong>{institution.headTeacherName}</strong> · সিট ধারণক্ষমতা:{' '}
            <span className="font-mono tabular-nums font-semibold">
              {toBengaliDigits(totals.activeCount)}/{toBengaliDigits(institution.maxSeats)}
            </span>{' '}
            জন সক্রিয় শিক্ষক
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="glass-surface rounded-2xl px-4 py-3 flex items-center gap-3">
            <div>
              <div className="text-[11px] text-[#3F5247]">শিক্ষক জয়েন কোড</div>
              <div className="text-sm font-mono font-bold text-[#132219]">
                {institution.joinCode}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyJoinCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold btn-3d-glass text-[#132219] rounded-xl cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>কপি হয়েছে</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>কপি</span>
                </>
              )}
            </button>
          </div>

          <div
            className={`px-4 py-3 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
              institution.seatPlan === 'pro_school'
                ? 'bg-[#DCFCE7] text-[#14532D] border border-[#15803D]/30'
                : 'glass-well text-[#3F5247]'
            }`}
          >
            {institution.seatPlan === 'pro_school' ? (
              <>
                <Crown className="w-4 h-4 text-[#15803D]" />
                <span>স্কুল প্রো সিট সক্রিয়</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#3F5247]" />
                <span>স্ট্যান্ডার্ড স্কুল প্ল্যান</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Pro License Banner */}
      {institution.seatPlan !== 'pro_school' && (
        <div className="glass-well rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2C3E33]">
          <div>
            <strong>প্রাতিষ্ঠানিক প্রো সিট (B2B):</strong> এই বিদ্যালয়টি বর্তমানে স্ট্যান্ডার্ড প্ল্যানে রয়েছে। সুপার অ্যাডমিন অনুমোদন করলে বিদ্যালয়ের সকল সক্রিয় শিক্ষক স্বয়ংক্রিয়ভাবে প্রো এক্সেস পাবেন।
          </div>
          <span className="font-mono font-semibold text-[#15803D] shrink-0">
            সর্বোচ্চ সিট: {toBengaliDigits(institution.maxSeats)}টি
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-[#ECF2ED]/90 border-[#15803D]/30 text-[#14532D]'
              : 'bg-[#FEF2F2]/90 border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card-3d rounded-2xl p-5 space-y-1">
          <div className="text-xs text-[#3F5247] inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#15803D]" />
            <span>মোট সংযুক্ত শিক্ষক</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#132219]">
            {toBengaliDigits(totals.memberCount)} জন
          </div>
          <div className="text-[11px] text-[#5B7063]">
            সক্রিয় সিট: {toBengaliDigits(totals.activeCount)} জন
          </div>
        </div>

        <div className="glass-card-3d rounded-2xl p-5 space-y-1">
          <div className="text-xs text-[#3F5247] inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#15803D]" />
            <span>মোট সম্পন্ন মডিউল</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D]">
            {toBengaliDigits(totals.totalLessons)}টি
          </div>
          <div className="text-[11px] text-[#5B7063]">
            সকল শিক্ষকের যৌথ লেসন সম্পন্নতা
          </div>
        </div>

        <div className="glass-card-3d rounded-2xl p-5 space-y-1">
          <div className="text-xs text-[#3F5247] inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#15803D]" />
            <span>মোট অধ্যয়ন সময়</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#132219]">
            {toBengaliDigits(totals.totalMinutes)} মিনিট
          </div>
          <div className="text-[11px] text-[#5B7063]">
            ভিডিও ও ইন্টারেক্টিভ পাঠ সময়
          </div>
        </div>

        <div className="glass-card-3d rounded-2xl p-5 space-y-1">
          <div className="text-xs text-[#3F5247] inline-flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[#15803D]" />
            <span>অর্জিত CPD সনদ</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B45309]">
            {toBengaliDigits(totals.totalCerts)}টি
          </div>
          <div className="text-[11px] text-[#5B7063]">
            উত্তীর্ণ মূল্যায়ন ও সনদ
          </div>
        </div>
      </div>

      {/* Teacher Roster Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/75 flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-[#132219]">
            বিদ্যালয়ের শিক্ষক অগ্রগতি তালিকা ({toBengaliDigits(sortedMembers.length)})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/75 bg-white/40 text-[#3F5247]">
                <th className="py-3 px-4 font-semibold">শিক্ষকের নাম ও পদবি</th>
                <th className="py-3 px-4 font-semibold">ভূমিকা ও সিট</th>
                <th className="py-3 px-4 font-semibold">সম্পন্ন পাঠ</th>
                <th className="py-3 px-4 font-semibold">অধ্যয়ন সময়</th>
                <th className="py-3 px-4 font-semibold">কুইজ গড়</th>
                <th className="py-3 px-4 font-semibold">অর্জিত সনদ</th>
                {isHeadTeacher && (
                  <th className="py-3 px-4 font-semibold text-right">নিয়ন্ত্রণ</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/75">
              {sortedMembers.map((member) => {
                const isSelf = member.uid === authUser.uid;
                const isBusy = busyUid === member.uid;
                return (
                  <tr
                    key={member.uid}
                    className="hover:bg-white/45 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#132219]">
                        {member.displayName}
                        {isSelf && (
                          <span className="ml-1.5 text-[11px] font-medium text-[#15803D]">
                            (আপনি)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#3F5247]">
                        {member.designation || 'শিক্ষক'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#132219]">
                        {member.role === 'head_teacher'
                          ? 'প্রধান শিক্ষক'
                          : 'শিক্ষক'}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          member.seatStatus === 'active'
                            ? 'text-[#15803D]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {member.seatStatus === 'active' ? 'সক্রিয় সিট' : 'স্থগিত সিট'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#132219]">
                      {toBengaliDigits(member.completedLessonsCount)}টি
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#3F5247]">
                      {toBengaliDigits(member.totalStudyMinutes)} মিনিট
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#15803D]">
                      {toBengaliDigits(member.avgQuizPercentage)}%
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#132219]">
                      {toBengaliDigits(member.certificatesCount)}টি
                    </td>

                    {isHeadTeacher && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {member.role !== 'head_teacher' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              const nextStatus =
                                member.seatStatus === 'active'
                                  ? 'revoked'
                                  : 'active';
                              setBusyUid(member.uid);
                              setFeedback(null);
                              try {
                                await onToggleMemberSeat(member.uid, nextStatus);
                                setFeedback({
                                  type: 'success',
                                  text: `${member.displayName}-এর সিট অবস্থা আপডেট করা হয়েছে।`
                                });
                              } catch {
                                setFeedback({
                                  type: 'error',
                                  text: 'সিট আপডেট করতে সমস্যা হয়েছে।'
                                });
                              } finally {
                                setBusyUid(null);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 ${
                              member.seatStatus === 'active'
                                ? 'text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA]'
                                : 'text-[#15803D] bg-[#DCFCE7] border border-[#15803D]/30'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : member.seatStatus === 'active' ? (
                              <UserX className="w-3.5 h-3.5" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {member.seatStatus === 'active'
                                ? 'সিট স্থগিত'
                                : 'সিট সক্রিয়'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#5B7063]">
                            অ্যাডমিন
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
