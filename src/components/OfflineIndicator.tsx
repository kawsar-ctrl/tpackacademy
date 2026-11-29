import React, { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef(isOnline);
  const [reconnectedNotice, setReconnectedNotice] = useState(false);

  useEffect(() => {
    if (!prevOnlineRef.current && isOnline) {
      setReconnectedNotice(true);
      const timer = window.setTimeout(() => setReconnectedNotice(false), 3800);
      prevOnlineRef.current = isOnline;
      return () => window.clearTimeout(timer);
    }
    prevOnlineRef.current = isOnline;
    return undefined;
  }, [isOnline]);

  if (isOnline && !reconnectedNotice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-4 z-50 max-w-sm rounded-2xl px-4 py-3 shadow-lg border backdrop-blur-xl flex items-center gap-3 text-xs ${
        !isOnline
          ? 'bg-[#FFFBEB]/95 border-[#FDE68A] text-[#92400E]'
          : 'bg-[#ECFDF5]/95 border-[#BBF7D0] text-[#14532D]'
      }`}
    >
      <div className="w-8 h-8 rounded-xl bg-white/85 flex items-center justify-center shrink-0">
        {!isOnline ? (
          <WifiOff className="w-4 h-4 text-[#B45309]" />
        ) : (
          <Wifi className="w-4 h-4 text-[#15803D]" />
        )}
      </div>
      <div className="space-y-0.5">
        <div className="font-bold">
          {!isOnline ? 'অফলাইন অধ্যয়ন মোড সক্রিয়' : 'অনলাইন সংযোগ ফিরে এসেছে'}
        </div>
        <div className="opacity-90 leading-snug">
          {!isOnline
            ? 'ক্যাশকৃত মডিউল, লেসন প্ল্যান ও নোট পড়তে পারবেন; অনলাইন হলেই ক্লাউডে সিঙ্ক হবে।'
            : 'আপনার অগ্রগতি স্বয়ংক্রিয়ভাবে ক্লাউডের সাথে সিঙ্ক হচ্ছে।'}
        </div>
      </div>
    </div>
  );
};
