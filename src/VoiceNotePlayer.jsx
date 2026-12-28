import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

const WAVE_HEIGHTS = [35, 62, 48, 84, 56, 95, 44, 72, 88, 52, 68, 92, 40, 78, 60, 86, 50, 74, 42, 64];

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function VoiceNotePlayer({ src, autoPlay = false }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [rate, setRate] = useState(1);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !autoPlay) return;
    el.play().catch(() => {});
  }, [src, autoPlay]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleSeek = (e) => {
    const el = audioRef.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
  };

  const cycleSpeed = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div className="voice-note-card">
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime || 0;
          const dur = e.currentTarget.duration || duration || 1;
          setCurrentTime(cur);
          setProgress(Math.min(1, cur / dur));
        }}
      />

      <button
        type="button"
        className="vn-play-btn"
        onClick={togglePlay}
        aria-label={playing ? 'إيقاف الريكورد' : 'تشغيل الريكورد'}
      >
        {playing ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: 2 }} />}
      </button>

      <div className="vn-waves" onClick={handleSeek} role="slider" aria-label="شريط الريكورد" aria-valuenow={Math.round(progress * 100)}>
        {WAVE_HEIGHTS.map((h, i) => {
          const filled = i / WAVE_HEIGHTS.length <= progress;
          return (
            <div
              key={i}
              className={`vn-bar ${filled ? 'filled' : ''}`}
              style={{ height: `${h}%` }}
            />
          );
        })}
      </div>

      <div className="vn-meta">
        <span>{formatTime(playing ? currentTime : duration)}</span>
        <button type="button" className="vn-speed" onClick={cycleSpeed} title="سرعة الريكورد">
          {rate}x
        </button>
      </div>
    </div>
  );
}
