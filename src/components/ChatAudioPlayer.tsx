import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Mic } from 'lucide-react';
import { formatAudioDuration } from '../utils/chatHelpers';

interface ChatAudioPlayerProps {
  src: string;
  initialDuration?: number;
  isOwn: boolean;
}

export function ChatAudioPlayer({
  src,
  initialDuration = 0,
  isOwn,
}: ChatAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (initialDuration > 0) setDuration(initialDuration);
  }, [src, initialDuration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
    } else {
      el.play().catch(() => {
        setIsPlaying(false);
      });
    }
  };

  const handleSeek = (value: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(duration) || duration <= 0) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  const safeDuration =
    Number.isFinite(duration) && duration > 0 ? duration : initialDuration || 1;
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border min-w-[220px] sm:min-w-[250px] ${
        isOwn
          ? 'bg-black/20 border-black/15'
          : 'bg-[#0B101B] border-white/[0.08]'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
          isOwn
            ? 'bg-black/80 text-[#E5B338] hover:bg-black'
            : 'bg-[#E5B338] text-black hover:bg-[#F0C454]'
        }`}
        aria-label={isPlaying ? 'إيقاف التسجيل الصوتي' : 'تشغيل التسجيل الصوتي'}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current -mr-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="relative h-5 flex items-center">
          <div
            className={`w-full h-1.5 rounded-full overflow-hidden ${
              isOwn ? 'bg-black/20' : 'bg-white/[0.12]'
            }`}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-75 ${
                isOwn ? 'bg-black/75' : 'bg-[#E5B338]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.1}
            value={Math.min(currentTime, safeDuration)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="تقديم أو تأخير الصوت"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        <div
          className={`flex items-center justify-between text-[10px] font-mono-num ${
            isOwn ? 'text-black/70 font-bold' : 'text-[#8E9BB0]'
          }`}
        >
          <span>{formatAudioDuration(isPlaying ? currentTime : duration)}</span>
          <span className="inline-flex items-center gap-1">
            <Mic className="w-2.5 h-2.5" aria-hidden="true" />
            <span>تسجيل صوتي</span>
          </span>
        </div>
      </div>
    </div>
  );
}
