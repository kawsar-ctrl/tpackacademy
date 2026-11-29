import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Film,
  HardDriveDownload,
  Loader2,
  Lock,
  Search,
  Square,
  Video,
  Volume2
} from 'lucide-react';
import {
  Course,
  CourseCategory,
  Lesson,
  LessonMaterial,
  UploadedMaterialItem
} from '../types/lms';
import { downloadMaterialHandout, toBengaliDigits } from '../utils/lmsHelpers';
import { parseVideoSource } from '../utils/accessHelpers';
import { getMaterialVideoBlob } from '../utils/videoStorage';
import {
  getSavedTtsVoicePreference,
  getTotalCachedTtsStats,
  prefetchCoursesTtsAudio
} from '../utils/ttsCache';
import {
  abortSwAudioPrecache,
  subscribeSwAudioPrecacheProgress,
  triggerFullLibrarySwAudioPrecache
} from '../utils/swAudioPrecache';
import { ACADEMIES } from '../data/academiesData';

interface MaterialsLibraryViewProps {
  courses: Course[];
  uploadedMaterials?: UploadedMaterialItem[];
  readMaterialIds: string[];
  canPlayVideos: boolean;
  canDownloadMaterials: boolean;
  onMarkMaterialRead: (materialId: string) => void;
  onOpenLessonInClassroom: (courseId: string, lessonId: string) => void;
  onOpenUpgradeModal: () => void;
}

interface UnifiedMaterialEntry {
  kind: 'lesson' | 'uploaded';
  id: string;
  courseId: string;
  courseTitle: string;
  lessonId?: string;
  lessonNumber?: string;
  category: Exclude<CourseCategory, 'all'>;
  categoryLabel: string;
  title: string;
  formatLabel: string;
  readTime: string;
  summary: string;
  keyPoints: string[];
  classroomActivity: LessonMaterial['classroomActivity'];
  actionChecklist: string[];
  formulaOrMetric?: LessonMaterial['formulaOrMetric'];
  lessonRef?: Lesson;
  attachmentName?: string;
  attachmentContent?: string;
  attachmentMimeType?: string;
  videoSourceType?: 'none' | 'link' | 'upload';
  videoUrl?: string;
  videoFileName?: string;
  videoFileSizeLabel?: string;
}

function downloadUploadedMaterialFile(entry: UnifiedMaterialEntry): void {
  const hasRawAttachment = Boolean(entry.attachmentContent?.trim());
  const lines = [
    '====================================================================',
    'TPACK Academy — শিক্ষক প্রশিক্ষণ উপকরণ (অ্যাডমিন পোর্টাল)',
    '====================================================================',
    `কোর্স: ${entry.courseTitle}`,
    `শিরোনাম: ${entry.title}`,
    `ধরন: ${entry.formatLabel} | পাঠ সময়: ${entry.readTime}`,
    '',
    '--- শ্রেণিকক্ষ প্রয়োগ তথ্য ---',
    `উপযোগী শ্রেণি: ${entry.classroomActivity.gradeLevel}`,
    `সময়কাল: ${entry.classroomActivity.duration}`,
    `মূল শিখনফল: ${entry.classroomActivity.objective}`,
    '',
    '--- সারসংক্ষেপ ---',
    entry.summary,
    ...(entry.keyPoints.length > 0
      ? [
          '',
          '--- শিক্ষণ কৌশল ও মূল বিষয়সমূহ ---',
          ...entry.keyPoints.map((pt, i) => `${toBengaliDigits(i + 1)}. ${pt}`)
        ]
      : []),
    ...(entry.actionChecklist.length > 0
      ? [
          '',
          '--- শ্রেণিকক্ষ প্রস্তুতি চেকলিস্ট ---',
          ...entry.actionChecklist.map((item) => `[ ] ${item}`)
        ]
      : []),
    ...(hasRawAttachment
      ? [
          '',
          `--- সংযুক্ত ডকুমেন্ট (${entry.attachmentName || 'attachment.txt'}) ---`,
          entry.attachmentContent || ''
        ]
      : []),
    '',
    '====================================================================',
    '© ২০২৬ TPACK Academy'
  ];

  const content = lines.join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${entry.id}-material.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function downloadRawAttachment(entry: UnifiedMaterialEntry): void {
  if (!entry.attachmentContent) return;
  const blob = new Blob([entry.attachmentContent], {
    type: entry.attachmentMimeType || 'text/plain;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = entry.attachmentName || `${entry.id}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const MaterialsLibraryView: React.FC<MaterialsLibraryViewProps> = ({
  courses,
  uploadedMaterials = [],
  readMaterialIds,
  canPlayVideos,
  canDownloadMaterials,
  onMarkMaterialRead,
  onOpenLessonInClassroom,
  onOpenUpgradeModal
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CourseCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    courses[0]?.lessons[0]?.material.id ?? uploadedMaterials[0]?.id ?? ''
  );
  const [uploadedVideoObjectUrl, setUploadedVideoObjectUrl] =
    useState<string>('');
  const [videoSeekWarning, setVideoSeekWarning] = useState<string | null>(null);
  const maxVideoTimeRef = useRef<Record<string, number>>({});
  const [offlineCaching, setOfflineCaching] = useState(false);
  const [voiceCaching, setVoiceCaching] = useState(false);
  const [voiceCacheProgress, setVoiceCacheProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [cachedVoiceLessonsCount, setCachedVoiceLessonsCount] = useState(0);
  const voicePrefetchAbortRef = useRef<AbortController | null>(null);
  const [offlinePackStatus, setOfflinePackStatus] = useState<string | null>(() => {
    try {
      const saved = window.localStorage.getItem('tpack-offline-pack-meta-v1');
      if (!saved) return null;
      const parsed = JSON.parse(saved) as { count?: number; savedAt?: string };
      if (parsed.count) {
        return `অফলাইন প্যাক সংরক্ষিত (${toBengaliDigits(parsed.count)}টি উপকরণ)`;
      }
      return null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    const voiceName = getSavedTtsVoicePreference();
    void getTotalCachedTtsStats(courses, voiceName).then((stats) => {
      if (active) {
        setCachedVoiceLessonsCount(stats.cachedLessonIds.length);
      }
    });
    const unsubscribe = subscribeSwAudioPrecacheProgress((progress) => {
      if (!active) return;
      if (progress.mode === 'manual') {
        if (progress.active) {
          setVoiceCaching(true);
          setVoiceCacheProgress({
            done: progress.done,
            total: progress.total
          });
        } else {
          setVoiceCaching(false);
          setVoiceCacheProgress(null);
          void getTotalCachedTtsStats(courses, voiceName).then((stats) => {
            if (active) {
              setCachedVoiceLessonsCount(stats.cachedLessonIds.length);
            }
          });
        }
      } else if (!progress.active) {
        void getTotalCachedTtsStats(courses, voiceName).then((stats) => {
          if (active) {
            setCachedVoiceLessonsCount(stats.cachedLessonIds.length);
          }
        });
      }
    });
    return () => {
      active = false;
      unsubscribe();
      voicePrefetchAbortRef.current?.abort();
    };
  }, [courses]);

  const handleSaveOfflineVoicePack = async () => {
    if (voiceCaching) {
      voicePrefetchAbortRef.current?.abort();
      await abortSwAudioPrecache();
      setVoiceCaching(false);
      setVoiceCacheProgress(null);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    const voiceName = getSavedTtsVoicePreference();
    const totalLessons = courses.reduce((acc, c) => acc + c.lessons.length, 0);
    setVoiceCaching(true);
    setVoiceCacheProgress({ done: 0, total: totalLessons * 4 });

    const sentToSw = await triggerFullLibrarySwAudioPrecache(courses, voiceName);
    if (sentToSw) {
      return;
    }

    // Fallback to direct client prefetch if Service Worker is not active
    const controller = new AbortController();
    voicePrefetchAbortRef.current = controller;

    try {
      await prefetchCoursesTtsAudio({
        courses,
        voiceName,
        signal: controller.signal,
        onProgress: (done, total) => {
          setVoiceCacheProgress({ done, total });
        }
      });
      const stats = await getTotalCachedTtsStats(courses, voiceName);
      setCachedVoiceLessonsCount(stats.cachedLessonIds.length);
    } finally {
      setVoiceCaching(false);
      setVoiceCacheProgress(null);
    }
  };

  const handleSaveOfflineStudyPack = async () => {
    setOfflineCaching(true);
    try {
      const packSnapshot = allMaterials.map((m) => ({
        id: m.id,
        courseId: m.courseId,
        title: m.title,
        summary: m.summary,
        keyPoints: m.keyPoints,
        actionChecklist: m.actionChecklist
      }));
      window.localStorage.setItem(
        'tpack-offline-study-pack-v1',
        JSON.stringify(packSnapshot)
      );
      window.localStorage.setItem(
        'tpack-offline-pack-meta-v1',
        JSON.stringify({
          count: packSnapshot.length,
          savedAt: new Date().toISOString()
        })
      );

      if (typeof window !== 'undefined' && 'caches' in window) {
        const cache = await window.caches.open('tpack-offline-pack-v1');
        const coverUrls = Array.from(
          new Set(courses.map((c) => c.imagePath).filter(Boolean))
        );
        await Promise.all(
          coverUrls.map(async (url) => {
            try {
              const req = new Request(url, { mode: 'no-cors' });
              const res = await fetch(req);
              if (res) {
                await cache.put(req, res);
              }
            } catch {
              // Ignore individual asset fetch failures offline
            }
          })
        );
      }

      setOfflinePackStatus(
        `অফলাইন প্যাক সংরক্ষিত (${toBengaliDigits(packSnapshot.length)}টি উপকরণ)`
      );
    } finally {
      setOfflineCaching(false);
    }
  };

  const allMaterials: UnifiedMaterialEntry[] = useMemo(() => {
    const lessonEntries: UnifiedMaterialEntry[] = courses.flatMap((course) =>
      course.lessons.map((lesson) => ({
        kind: 'lesson' as const,
        id: lesson.material.id,
        courseId: course.id,
        courseTitle: course.title,
        lessonId: lesson.id,
        lessonNumber: lesson.number,
        category: course.category,
        categoryLabel: course.categoryLabel,
        title: lesson.material.title,
        formatLabel: lesson.material.formatLabel,
        readTime: lesson.material.readTime,
        summary: lesson.material.summary,
        keyPoints: lesson.material.keyPoints,
        classroomActivity: lesson.material.classroomActivity,
        actionChecklist: lesson.material.actionChecklist,
        formulaOrMetric: lesson.material.formulaOrMetric,
        lessonRef: lesson
      }))
    );

    const standaloneEntries: UnifiedMaterialEntry[] = uploadedMaterials.map(
      (mat) => ({
        kind: 'uploaded' as const,
        id: mat.id,
        courseId: mat.courseId,
        courseTitle: mat.courseTitle,
        lessonNumber: 'সংযুক্ত উপকরণ',
        category: mat.category,
        categoryLabel: mat.categoryLabel,
        title: mat.title,
        formatLabel: mat.formatLabel,
        readTime: mat.readTime,
        summary: mat.summary,
        keyPoints: mat.keyPoints,
        classroomActivity: mat.classroomActivity,
        actionChecklist: mat.actionChecklist,
        attachmentName: mat.attachmentName,
        attachmentContent: mat.attachmentContent,
        attachmentMimeType: mat.attachmentMimeType,
        videoSourceType: mat.videoSourceType ?? 'none',
        videoUrl: mat.videoUrl ?? '',
        videoFileName: mat.videoFileName ?? '',
        videoFileSizeLabel: mat.videoFileSizeLabel ?? ''
      })
    );

    return [...standaloneEntries, ...lessonEntries];
  }, [courses, uploadedMaterials]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMaterials.filter((entry) => {
      const matchesCat =
        categoryFilter === 'all' || entry.category === categoryFilter;
      const matchesSearch =
        !q ||
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.courseTitle.toLowerCase().includes(q) ||
        (entry.attachmentName?.toLowerCase().includes(q) ?? false);
      return matchesCat && matchesSearch;
    });
  }, [allMaterials, categoryFilter, searchQuery]);

  const activeEntry =
    filteredMaterials.find((entry) => entry.id === selectedMaterialId) ??
    filteredMaterials[0] ??
    allMaterials[0];

  useEffect(() => {
    let activeUrl = '';
    let cancelled = false;
    setUploadedVideoObjectUrl('');

    if (
      activeEntry &&
      activeEntry.videoSourceType === 'upload' &&
      canPlayVideos
    ) {
      void getMaterialVideoBlob(activeEntry.id).then((blob) => {
        if (cancelled || !blob) return;
        activeUrl = URL.createObjectURL(blob);
        setUploadedVideoObjectUrl(activeUrl);
      });
    }

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [activeEntry?.id, activeEntry?.videoSourceType, canPlayVideos]);

  useEffect(() => {
    setVideoSeekWarning(null);
  }, [activeEntry?.id]);

  const handleDirectVideoTimeUpdate = (
    entryId: string,
    video: HTMLVideoElement
  ) => {
    if (video.seeking) return;
    const prevMax = maxVideoTimeRef.current[entryId] ?? 0;
    if (video.currentTime <= prevMax + 1.5) {
      maxVideoTimeRef.current[entryId] = Math.max(prevMax, video.currentTime);
    }
  };

  const handleDirectVideoSeeking = (
    entryId: string,
    video: HTMLVideoElement
  ) => {
    const prevMax = maxVideoTimeRef.current[entryId] ?? 0;
    if (video.currentTime > prevMax + 1) {
      video.currentTime = prevMax;
      setVideoSeekWarning(
        'ভিডিও সামনে টেনে দেখা যাবে না — সম্পূর্ণ ভিডিও ধারাবাহিকভাবে দেখুন।'
      );
    } else {
      setVideoSeekWarning(null);
    }
  };

  const readCount = allMaterials.filter((e) =>
    readMaterialIds.includes(e.id)
  ).length;

  const targetCourseForActive = activeEntry
    ? courses.find((c) => c.id === activeEntry.courseId)
    : undefined;
  const targetLessonId =
    activeEntry?.lessonId ?? targetCourseForActive?.lessons[0]?.id;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/75">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-3xl font-bold text-[#132219] tracking-tight">
            শিক্ষক প্রশিক্ষণ উপকরণ ও লেসন প্ল্যান লাইব্রেরি
          </h1>
          <p className="text-sm sm:text-base text-[#3F5247]">
            শ্রেণিকক্ষে পাঠদানের জন্য TPACK গাইড, 5E লেসন প্ল্যান, মূল্যায়ন রুব্রিক ও অ্যাকশন রিসার্চ ওয়ার্কশিট পড়ুন এবং হ্যান্ডআউট ডাউনলোড করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={offlineCaching}
            onClick={handleSaveOfflineStudyPack}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold btn-3d-glass text-[#132219] rounded-xl cursor-pointer disabled:opacity-60"
          >
            {offlineCaching ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#15803D]" />
            ) : (
              <HardDriveDownload className="w-4 h-4 text-[#15803D]" />
            )}
            <span>
              {offlinePackStatus || 'অফলাইন অধ্যয়ন প্যাক সংরক্ষণ'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveOfflineVoicePack()}
            title="সকল এক্সপ্লেইনার ভিডিও লেসনের বাংলা ভয়েস অফলাইন প্লেব্যাকের জন্য ডিভাইসে সেভ করুন"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold btn-3d-glass text-[#132219] rounded-xl cursor-pointer"
          >
            {voiceCaching ? (
              <>
                <Square className="w-3.5 h-3.5 text-[#DC2626] fill-current" />
                <span>
                  ভয়েস সেভ হচ্ছে ({toBengaliDigits(voiceCacheProgress?.done ?? 0)}/
                  {toBengaliDigits(voiceCacheProgress?.total ?? 0)}) · থামুন
                </span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-[#15803D]" />
                <span>
                  {cachedVoiceLessonsCount > 0
                    ? `অফলাইন বাংলা ভয়েস (${toBengaliDigits(cachedVoiceLessonsCount)}টি লেসন সেভ)`
                    : 'অফলাইন বাংলা ভয়েস সেভ'}
                </span>
              </>
            )}
          </button>

          <div className="glass-well rounded-xl px-4 py-2 text-sm font-mono tabular-nums text-[#15803D] font-semibold shrink-0">
            পঠিত উপকরণ: {toBengaliDigits(readCount)} / {toBengaliDigits(allMaterials.length)}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1.5 glass-well rounded-xl w-fit">
          {(
            [
              { id: 'all', label: 'সকল একাডেমি' },
              ...ACADEMIES.map((a) => ({ id: a.id, label: a.shortLabel }))
            ] as { id: CourseCategory; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === tab.id
                  ? 'btn-3d-glass text-[#132219] font-semibold'
                  : 'text-[#3F5247] hover:text-[#132219]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="w-4 h-4 text-[#3F5247] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="লেসন প্ল্যান বা রুব্রিক খুঁজুন..."
            aria-label="প্রশিক্ষণ উপকরণ খুঁজুন"
            className="w-full pl-10 pr-4 py-2.5 text-sm glass-input rounded-xl text-[#132219] placeholder:text-[#5B7063] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
          />
        </div>
      </div>

      {/* Empty State vs Populated Split View */}
      {filteredMaterials.length === 0 || !activeEntry ? (
        <div className="glass-surface rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl glass-3d-icon-well flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6 text-[#15803D]" />
          </div>
          <h2 className="text-lg font-semibold text-[#132219]">
            কোনো প্রশিক্ষণ উপকরণ পাওয়া যায়নি
          </h2>
          <p className="text-sm text-[#3F5247]">
            অনুগ্রহ করে অন্য কিওয়ার্ড দিয়ে খুঁজুন অথবা সব ফিল্টার রিসেট করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
            className="mt-2 px-5 py-2.5 text-xs font-semibold btn-3d-emerald rounded-xl cursor-pointer"
          >
            সব উপকরণ দেখান
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Material Index List */}
          <div className="lg:col-span-5 glass-surface rounded-2xl divide-y divide-white/75 overflow-hidden">
            {filteredMaterials.map((entry) => {
              const isSelected = activeEntry.id === entry.id;
              const isRead = readMaterialIds.includes(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedMaterialId(entry.id)}
                  className={`w-full text-left p-4 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#ECF2ED]/85 shadow-inner'
                      : 'hover:bg-white/50'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-[#3F5247] flex items-center gap-1.5 truncate">
                      <span>{entry.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.formatLabel}</span>
                      {entry.kind === 'uploaded' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#15803D] font-medium">
                            আপলোডকৃত
                          </span>
                        </>
                      )}
                      {entry.videoSourceType && entry.videoSourceType !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[#15803D] font-medium">
                            <Video className="w-3 h-3" />
                            <span>ভিডিও</span>
                          </span>
                        </>
                      )}
                    </div>
                    <div
                      className={`text-sm leading-snug ${
                        isSelected
                          ? 'font-bold text-[#132219]'
                          : 'font-semibold text-[#2C3E33]'
                      }`}
                    >
                      {entry.title}
                    </div>
                  </div>
                  {isRead && (
                    <CheckCircle2
                      className="w-4 h-4 text-[#15803D] shrink-0 mt-1"
                      aria-label="পঠিত"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Material Reader Pane */}
          <div className="lg:col-span-7 glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2 pb-5 border-b border-white/75">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F5247]">
                <span>{activeEntry.courseTitle}</span>
                {activeEntry.lessonNumber && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeEntry.lessonNumber}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{activeEntry.readTime}</span>
              </div>
              <h2 className="text-2xl font-bold text-[#132219]">
                {activeEntry.title}
              </h2>
            </div>

            {activeEntry.videoSourceType &&
              activeEntry.videoSourceType !== 'none' && (
                <div className="rounded-2xl glass-well p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#132219]">
                    <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                      <Film className="w-4 h-4" />
                      <span>
                        {activeEntry.videoSourceType === 'link'
                          ? 'সংযুক্ত প্রশিক্ষণ ভিডিও (লিংক)'
                          : `আপলোডকৃত ভিডিও: ${activeEntry.videoFileName || 'video.mp4'}`}
                      </span>
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3F5247]">
                        <Lock className="w-3 h-3 text-[#B45309]" />
                        <span>টেনে সামনে নেওয়া বন্ধ</span>
                      </span>
                      {activeEntry.videoFileSizeLabel && (
                        <span className="font-mono text-[#3F5247]">
                          {activeEntry.videoFileSizeLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {!canPlayVideos ? (
                    <div className="p-6 rounded-xl bg-white/75 border border-white text-center space-y-3">
                      <Lock className="w-6 h-6 text-[#15803D] mx-auto" />
                      <div className="text-sm font-bold text-[#132219]">
                        ভিডিও উপকরণ দেখতে বার্ষিক প্রো প্ল্যান প্রয়োজন
                      </div>
                      <button
                        type="button"
                        onClick={onOpenUpgradeModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-3d-emerald rounded-xl cursor-pointer"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>১,০০০ টাকায় ১ বছরের ফুল এক্সেস নিন</span>
                      </button>
                    </div>
                  ) : activeEntry.videoSourceType === 'link' ? (
                    (() => {
                      const parsed = parseVideoSource(activeEntry.videoUrl);
                      if (parsed.kind === 'invalid') {
                        return (
                          <div className="text-xs text-[#B91C1C]">
                            ভিডিও লিংকটি লোড করা যায়নি।
                          </div>
                        );
                      }
                      return (
                        <div className="aspect-video w-full rounded-xl overflow-hidden bg-black/90 border border-white/80">
                          {parsed.kind === 'direct' ? (
                            <video
                              src={parsed.embedOrSrcUrl}
                              controls
                              onTimeUpdate={(e) =>
                                handleDirectVideoTimeUpdate(
                                  activeEntry.id,
                                  e.currentTarget
                                )
                              }
                              onSeeking={(e) =>
                                handleDirectVideoSeeking(
                                  activeEntry.id,
                                  e.currentTarget
                                )
                              }
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <iframe
                              src={parsed.embedOrSrcUrl}
                              title={activeEntry.title}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          )}
                        </div>
                      );
                    })()
                  ) : uploadedVideoObjectUrl ? (
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-black/90 border border-white/80">
                      <video
                        src={uploadedVideoObjectUrl}
                        controls
                        onTimeUpdate={(e) =>
                          handleDirectVideoTimeUpdate(
                            activeEntry.id,
                            e.currentTarget
                          )
                        }
                        onSeeking={(e) =>
                          handleDirectVideoSeeking(
                            activeEntry.id,
                            e.currentTarget
                          )
                        }
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="p-5 rounded-xl bg-white/70 text-xs text-[#3F5247] text-center">
                      এই ডিভাইসের লোকাল ভিডিও ফাইলটি পাওয়া যায়নি (অন্য ব্রাউজারে আপলোড করা হয়ে থাকলে অ্যাডমিন থেকে পুনরায় আপলোড বা ভিডিও লিংক যুক্ত করুন)।
                    </div>
                  )}

                  {videoSeekWarning && (
                    <div
                      role="status"
                      className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-xs font-medium text-amber-900"
                    >
                      {videoSeekWarning}
                    </div>
                  )}
                </div>
              )}

            <p className="text-[15px] leading-relaxed text-[#2C3E33]">
              {activeEntry.summary}
            </p>

            {/* Classroom Activity Box */}
            <div className="p-4 rounded-xl glass-well grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-xs text-[#3F5247]">উপযোগী শ্রেণি</div>
                <div className="text-xs font-semibold text-[#132219] mt-0.5">
                  {activeEntry.classroomActivity.gradeLevel}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#3F5247]">পিরিয়ড সময়</div>
                <div className="text-xs font-semibold text-[#132219] mt-0.5">
                  {activeEntry.classroomActivity.duration}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#3F5247]">মূল শিখনফল</div>
                <div className="text-xs font-medium text-[#132219] mt-0.5">
                  {activeEntry.classroomActivity.objective}
                </div>
              </div>
            </div>

            {activeEntry.keyPoints.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#132219]">
                  শিক্ষণ কৌশল ও মূল সারসংক্ষেপ
                </h3>
                <ul className="space-y-2.5">
                  {activeEntry.keyPoints.map((pt, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-sm leading-relaxed text-[#2C3E33]"
                    >
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#15803D] mt-0.5">
                        ০{toBengaliDigits(idx + 1)}.
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {activeEntry.formulaOrMetric && (
              <div className="p-4 rounded-xl glass-well space-y-1">
                <div className="text-xs font-semibold text-[#15803D]">
                  {activeEntry.formulaOrMetric.label}
                </div>
                <div className="font-mono text-sm font-semibold text-[#132219]">
                  {activeEntry.formulaOrMetric.expression}
                </div>
                <div className="text-xs text-[#3F5247]">
                  {activeEntry.formulaOrMetric.note}
                </div>
              </div>
            )}

            {activeEntry.actionChecklist.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#132219]">
                  শ্রেণিকক্ষ প্রস্তুতি চেকলিস্ট
                </h3>
                <ul className="space-y-1.5 text-sm text-[#2C3E33]">
                  {activeEntry.actionChecklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="text-[#15803D] font-bold">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {activeEntry.attachmentContent && (
              <div className="rounded-xl glass-well p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#132219]">
                    <FileText className="w-4 h-4 text-[#15803D]" />
                    <span>
                      সংযুক্ত নথি: {activeEntry.attachmentName || 'handout.txt'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canDownloadMaterials) {
                        onOpenUpgradeModal();
                        return;
                      }
                      downloadRawAttachment(activeEntry);
                      onMarkMaterialRead(activeEntry.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#15803D] btn-3d-glass rounded-lg cursor-pointer"
                  >
                    {canDownloadMaterials ? (
                      <Download className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {canDownloadMaterials
                        ? 'মূল ফাইল ডাউনলোড'
                        : 'মূল ফাইল (প্রো)'}
                    </span>
                  </button>
                </div>
                <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#2C3E33] glass-input rounded-xl p-3 font-sans">
                  {activeEntry.attachmentContent}
                </pre>
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-5 border-t border-white/75 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!canDownloadMaterials) {
                      onOpenUpgradeModal();
                      return;
                    }
                    if (activeEntry.lessonRef) {
                      downloadMaterialHandout(
                        activeEntry.courseTitle,
                        activeEntry.lessonRef
                      );
                    } else {
                      downloadUploadedMaterialFile(activeEntry);
                    }
                    onMarkMaterialRead(activeEntry.id);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold btn-3d-emerald rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  {canDownloadMaterials ? (
                    <Download className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>
                    {canDownloadMaterials
                      ? 'হ্যান্ডআউট ডাউনলোড (.TXT)'
                      : 'হ্যান্ডআউট ডাউনলোড (প্রো আনলক)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onMarkMaterialRead(activeEntry.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                  <span>
                    {readMaterialIds.includes(activeEntry.id)
                      ? 'পঠিত হিসেবে সংরক্ষিত'
                      : 'পঠিত চিহ্নিত করুন'}
                  </span>
                </button>
              </div>

              {targetCourseForActive && targetLessonId && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenLessonInClassroom(
                      targetCourseForActive.id,
                      targetLessonId
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                >
                  <span>
                    {activeEntry.kind === 'lesson'
                      ? 'ভিডিও লেসনে যান'
                      : 'কোর্সে প্রবেশ করুন'}
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
