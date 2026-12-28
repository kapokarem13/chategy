import React, { useEffect, useRef, useState } from 'react';
import { Download, Film, Pause, Play } from 'lucide-react';

export default function VideoPlayerCard({ videoData }) {
  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Native MP4/WebM video returned directly from server
  if (videoData?.type === 'native_video' && videoData.videoUrl) {
    return (
      <div className="media-card">
        <div className="media-card-head">
          <span>
            <Film size={15} /> فيديو بالذكاء الاصطناعي — شات إيجي
          </span>
          <a href={videoData.videoUrl} download="chategy-ai-video.mp4" className="game-btn">
            <Download size={14} /> تحميل
          </a>
        </div>
        <video src={videoData.videoUrl} controls autoPlay playsInline className="media-video" />
      </div>
    );
  }

  const frames = Array.isArray(videoData?.frames) ? videoData.frames : [];
  const audioUrl = videoData?.audioUrl || null;
  const caption = videoData?.caption || '';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || frames.length === 0) return;
    const ctx = canvas.getContext('2d');
    let animId = 0;
    let loadedImgs = [];
    let startTs = performance.now();
    const sceneMs = 3400;
    const fadeMs = 600;
    const totalMs = Math.max(1, frames.length) * sceneMs;

    const drawKenBurns = (img, sceneIdx, localT, alpha) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.save();
      ctx.globalAlpha = alpha;
      const zoom = 1 + localT * 0.16;
      const panX = (sceneIdx % 2 === 0 ? -1 : 1) * (localT - 0.5) * 32;
      const panY = (sceneIdx % 3 === 0 ? -1 : 1) * (localT - 0.5) * 14;
      const drawW = w * zoom;
      const drawH = h * zoom;
      ctx.drawImage(img, (w - drawW) / 2 + panX, (h - drawH) / 2 + panY, drawW, drawH);
      ctx.restore();
    };

    Promise.all(
      frames.map(
        (src) =>
          new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = src;
          })
      )
    ).then((imgs) => {
      loadedImgs = imgs.filter(Boolean);
      const render = (now) => {
        if (loadedImgs.length === 0) return;
        const elapsed = playing ? (now - startTs) % totalMs : 0;
        const sceneIdx = Math.min(loadedImgs.length - 1, Math.floor(elapsed / sceneMs));
        const sceneElapsed = elapsed % sceneMs;
        const localT = sceneElapsed / sceneMs;

        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#050816';
        ctx.fillRect(0, 0, w, h);

        drawKenBurns(loadedImgs[sceneIdx], sceneIdx, localT, 1);

        // Smooth crossfade into the next scene
        if (loadedImgs.length > 1 && sceneElapsed > sceneMs - fadeMs) {
          const nextIdx = (sceneIdx + 1) % loadedImgs.length;
          const fadeAlpha = (sceneElapsed - (sceneMs - fadeMs)) / fadeMs;
          drawKenBurns(loadedImgs[nextIdx], nextIdx, 0, fadeAlpha);
        }

        // Subtle bottom cinematic caption bar
        const grad = ctx.createLinearGradient(0, h - 76, 0, h);
        grad.addColorStop(0, 'rgba(5,8,22,0)');
        grad.addColorStop(1, 'rgba(5,8,22,0.86)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, h - 76, w, 76);

        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 14px Cairo, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`ChatEGY AI Studio • مشهد ${sceneIdx + 1}/${loadedImgs.length}`, w - 16, h - 42);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '15px Cairo, sans-serif';
        ctx.fillText(caption.slice(0, 65), w - 16, h - 18);

        if (playing) {
          animId = requestAnimationFrame(render);
        }
      };

      startTs = performance.now();
      render(startTs);
      if (playing) {
        animId = requestAnimationFrame(render);
      }
    });

    return () => cancelAnimationFrame(animId);
  }, [frames, caption, playing]);

  const togglePlay = () => {
    const next = !playing;
    setPlaying(next);
    if (audioRef.current) {
      if (next) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    }
  };

  const handleDownloadWebm = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') return;
    setExporting(true);
    setPlaying(true);
    try {
      const stream = canvas.captureStream(24);
      const chunks = [];
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'chategy-ai-video.webm';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setExporting(false);
      };
      rec.start();
      setTimeout(() => rec.stop(), Math.min(9000, frames.length * 3000));
    } catch {
      setExporting(false);
    }
  };

  return (
    <div className="media-card">
      <div className="media-card-head">
        <span>
          <Film size={15} /> فيديو AI سينمائي — شات إيجي
        </span>
        <div className="game-bar-actions">
          <button type="button" className="game-btn" onClick={togglePlay}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? 'إيقاف' : 'تشغيل'}
          </button>
          <button
            type="button"
            className="game-btn"
            onClick={handleDownloadWebm}
            disabled={exporting}
          >
            <Download size={14} />
            {exporting ? 'جاري التصدير...' : 'تحميل'}
          </button>
        </div>
      </div>

      <canvas ref={canvasRef} width={640} height={360} className="media-video" onClick={togglePlay} />
      {audioUrl && <audio ref={audioRef} src={audioUrl} />}
    </div>
  );
}
