import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { fetchVerifiedCertificate } from '../firebase';
import { VerifiedCertificateRecord } from '../types/lms';
import { toBengaliDigits } from '../utils/lmsHelpers';

interface CertificateVerifyViewProps {
  initialCertificateId?: string;
  onBackToHome: () => void;
  onOpenCertificateStudio?: () => void;
}

export const CertificateVerifyView: React.FC<CertificateVerifyViewProps> = ({
  initialCertificateId = '',
  onBackToHome,
  onOpenCertificateStudio
}) => {
  const [queryId, setQueryId] = useState(initialCertificateId);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(Boolean(initialCertificateId.trim()));
  const [verifiedCert, setVerifiedCert] = useState<
    Omit<VerifiedCertificateRecord, 'userId'> | null
  >(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const runLookup = async (rawId: string) => {
    const cleaned = rawId.trim();
    if (!cleaned) {
      setErrorText('অনুগ্রহ করে সনদ আইডি লিখুন (যেমন: TPACK-2026-...)।');
      setVerifiedCert(null);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setErrorText(null);
    setHasSearched(true);
    try {
      const record = await fetchVerifiedCertificate(cleaned);
      setVerifiedCert(record);
    } catch {
      setVerifiedCert(null);
      setErrorText('সনদ যাচাই করতে সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const trimmed = initialCertificateId.trim();
    if (trimmed) {
      setQueryId(trimmed);
      void runLookup(trimmed);
    }
  }, [initialCertificateId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(queryId);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/75">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>TPACK Academy · পাবলিক CPD সনদ যাচাইকরণ পোর্টাল</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#132219] tracking-tight">
            অনলাইন সার্টিফিকেট যাচাই (QR / ID Verification)
          </h1>
          <p className="text-sm text-[#3F5247]">
            যেকোনো শিক্ষকের CPD সার্টিফিকেটের নিচে থাকা QR কোড স্ক্যান করে বা সনদ আইডি দিয়ে লগইন ছাড়াই সত্যতা যাচাই করুন।
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#15803D]" />
          <span>কোর্স ক্যাটালগে ফিরুন</span>
        </button>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="glass-surface rounded-2xl p-6 space-y-4"
      >
        <label
          htmlFor="verify-cert-id-input"
          className="block text-xs font-semibold text-[#3F5247]"
        >
          সার্টিফিকেট আইডি লিখুন
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#3F5247] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="verify-cert-id-input"
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder="যেমন: TPACK-2026-8F2K9A"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono glass-input rounded-xl text-[#132219] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>সনদ যাচাই করুন</span>
          </button>
        </div>

        {errorText && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FEF2F2]/90 border border-[#FECACA] text-xs text-[#B91C1C] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}
      </form>

      {/* Lookup Results */}
      {loading ? (
        <div className="glass-surface rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#15803D] mx-auto" />
          <p className="text-sm font-medium text-[#3F5247]">
            ক্লাউড রেজিস্ট্রি থেকে সনদ তথ্য যাচাই করা হচ্ছে...
          </p>
        </div>
      ) : verifiedCert ? (
        <div className="glass-card-3d rounded-3xl p-6 sm:p-8 ring-1 ring-[#15803D]/35 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/75">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#15803D] text-white flex items-center justify-center shadow-sm shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#15803D]">
                  যাচাইকৃত অফিশিয়াল CPD সার্টিফিকেট
                </div>
                <h2 className="text-xl font-bold text-[#132219]">
                  {verifiedCert.recipientName}
                </h2>
              </div>
            </div>

            <div className="glass-well rounded-xl px-4 py-2 text-right">
              <div className="text-[11px] text-[#3F5247]">সনদ আইডি</div>
              <div className="text-xs font-mono font-bold text-[#132219]">
                {verifiedCert.certificateId}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-well rounded-2xl p-4 space-y-2">
              <div className="text-xs font-semibold text-[#3F5247] inline-flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#15803D]" />
                <span>প্রাপকের পরিচয়</span>
              </div>
              <div className="text-sm font-bold text-[#132219]">
                {verifiedCert.recipientName}
              </div>
              {verifiedCert.designation && (
                <div className="text-xs text-[#2C3E33]">
                  পদবি: {verifiedCert.designation}
                </div>
              )}
              {verifiedCert.schoolName && (
                <div className="text-xs text-[#2C3E33] inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>{verifiedCert.schoolName}</span>
                </div>
              )}
            </div>

            <div className="glass-well rounded-2xl p-4 space-y-2">
              <div className="text-xs font-semibold text-[#3F5247] inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#15803D]" />
                <span>সম্পন্নকৃত প্রশিক্ষণ কোর্স</span>
              </div>
              <div className="text-sm font-bold text-[#132219]">
                {verifiedCert.courseTitle}
              </div>
              <div className="text-xs text-[#2C3E33]">
                {verifiedCert.academyLabel || 'TPACK Academy'} ·{' '}
                {verifiedCert.cpdHoursLabel}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-well rounded-xl p-4">
              <div className="text-xs text-[#3F5247]">মূল্যায়ন স্কোর</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
                {toBengaliDigits(verifiedCert.percentage)}% (
                {toBengaliDigits(verifiedCert.score)}/
                {toBengaliDigits(verifiedCert.total)})
              </div>
            </div>

            <div className="glass-well rounded-xl p-4">
              <div className="text-xs text-[#3F5247]">প্রদানের তারিখ</div>
              <div className="text-sm font-bold text-[#132219] mt-1.5">
                {verifiedCert.issuedAtLabel || 'যাচাইকৃত'}
              </div>
            </div>

            <div className="glass-well rounded-xl p-4">
              <div className="text-xs text-[#3F5247]">সত্যতা অবস্থা</div>
              <div className="text-sm font-bold text-[#15803D] mt-1.5">
                বৈধ ও সক্রিয় (Authentic)
              </div>
            </div>
          </div>
        </div>
      ) : hasSearched && !errorText ? (
        <div className="glass-surface rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-[#B45309]">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#132219]">
            এই আইডির কোনো সনদ রেজিস্ট্রিতে পাওয়া যায়নি
          </h2>
          <p className="text-xs sm:text-sm text-[#3F5247] max-w-md mx-auto leading-relaxed">
            অনুগ্রহ করে সার্টিফিকেট আইডিটি সঠিকভাবে পরীক্ষা করুন। প্রাপক শিক্ষক সার্টিফিকেট স্টুডিও খুললে সনদটি স্বয়ংক্রিয়ভাবে পাবলিক ভেরিফিকেশন রেজিস্ট্রিতে যুক্ত হয়।
          </p>
          {onOpenCertificateStudio && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenCertificateStudio}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold btn-3d-glass text-[#132219] rounded-xl cursor-pointer"
              >
                <Award className="w-4 h-4 text-[#15803D]" />
                <span>সার্টিফিকেট স্টুডিওতে যান</span>
              </button>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
};
