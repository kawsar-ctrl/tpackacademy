import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false
}) => {
  const { canPromptInstall, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [iosModalOpen, setIosModalOpen] = useState(false);

  if (isInstalled || (!canPromptInstall && !isIOS)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canPromptInstall) {
            void promptInstall();
          } else if (isIOS) {
            setIosModalOpen(true);
          }
        }}
        className={`inline-flex items-center gap-1.5 font-semibold text-[#132219] btn-3d-glass rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2.5 text-xs min-h-[42px]'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-[#15803D]" />
        <span>অফলাইন অ্যাপ ইনস্টল</span>
      </button>

      {iosModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1E15]/40 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIosModalOpen(false);
          }}
        >
          <div className="w-full max-w-md glass-modal rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="glass-3d-icon-well w-9 h-9 rounded-xl flex items-center justify-center">
                  <Smartphone className="w-4 h-4 text-[#15803D]" />
                </span>
                <h3 className="text-base font-bold text-[#132219]">
                  iPhone / iPad-এ অ্যাপ ইনস্টল করুন
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                aria-label="বন্ধ করুন"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#3F5247] hover:bg-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-xs text-[#2C3E33] leading-relaxed list-decimal pl-4">
              <li>
                Safari ব্রাউজারের নিচের বারে থাকা{' '}
                <strong className="inline-flex items-center gap-1">
                  Share <Share className="w-3.5 h-3.5 text-[#15803D]" />
                </strong>{' '}
                আইকনে ট্যাপ করুন।
              </li>
              <li>
                নিচে স্ক্রল করে <strong>“Add to Home Screen”</strong> অপশনটি বেছে নিন।
              </li>
              <li>
                উপরে ডানদিকে <strong>“Add”</strong> চাপলেই TPACK Academy অফলাইন অ্যাপ হিসেবে যুক্ত হবে।
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setIosModalOpen(false)}
              className="w-full py-2.5 text-xs font-semibold btn-3d-emerald rounded-xl cursor-pointer"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
};
