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
    const sceneCount = Math.max(3, frames.length);
    const sceneMs = 3400;
    const fadeMs = 550;
    const totalMs = sceneCount * sceneMs;

    // Pre-generate subtle cinematic motion particles
    const particles = Array.from({ length: 24 }, (_, idx) => ({
      x: ((idx * 97) % 100) / 100,
      y: ((idx * 53) % 100) / 100,
      r: 1.2 + (idx % 3) * 0.9,
      speed: 0.04 + (idx % 5) * 0.015
    }));

    const drawCameraCut = (img, cutIdx, localT, alpha) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.save();
      ctx.globalAlpha = alpha;
      let zoom = 1.06 + localT * 0.16;
      let panX = 0;
      let panY = 0;
      if (cutIdx % 3 === 0) {
        // Cut 1: Wide establishing push-in
        zoom = 1.04 + localT * 0.16;
        panX = (localT - 0.5) * -28;
        panY = (localT - 0.5) * -10;
      } else if (cutIdx % 3 === 1) {
        // Cut 2: Dramatic close-up action pan
        zoom = 1.28 - localT * 0.1;
        panX = (localT - 0.5) * 56;
        panY = -12 + localT * 20;
      } else {
        // Cut 3: Epic climax slow pull-back
        zoom = 1.22 - localT * 0.18;
        panX = (0.5 - localT) * 34;
        panY = 8 - localT * 14;
      }
      const drawW = w * zoom;
      const drawH = h * zoom;
      ctx.drawImage(img, (w - drawW) / 2 + panX, (h - drawH) / 2 + panY, drawW, drawH);
      ctx.restore();
    };

    // Draw loading frame immediately while remote image loads
    ctx.fillStyle = '#070c1e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 16px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('جاري تحضير مشاهد الفيديو السينمائي...', canvas.width / 2, canvas.height / 2);

    Promise.all(
      frames.map(
        (src) =>
          new Promise((resolve) => {
            const img = new Image();
            if (!String(src).startsWith('data:')) {
              img.crossOrigin = 'anonymous';
            }
            img.onload = () => resolve(img);
            img.onerror = () => {
              // Retry without crossOrigin if CORS header absent
              if (img.crossOrigin) {
                const retryImg = new Image();
                retryImg.onload = () => resolve(retryImg);
                retryImg.onerror = () => resolve(null);
                retryImg.src = src;
              } else {
                resolve(null);
              }
            };
            img.src = src;
          })
      )
    ).then((imgs) => {
      loadedImgs = imgs.filter(Boolean);
      const render = (now) => {
        if (loadedImgs.length === 0) return;
        const elapsed = playing ? (now - startTs) % totalMs : 0;
        const cutIdx = Math.min(sceneCount - 1, Math.floor(elapsed / sceneMs));
        const sceneElapsed = elapsed % sceneMs;
        const localT = sceneElapsed / sceneMs;

        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#050816';
        ctx.fillRect(0, 0, w, h);

        const imgCur = loadedImgs[cutIdx % loadedImgs.length];
        drawCameraCut(imgCur, cutIdx, localT, 1);

        // Smooth crossfade into next camera cut / scene
        if (sceneElapsed > sceneMs - fadeMs) {
          const nextCut = (cutIdx + 1) % sceneCount;
          const imgNext = loadedImgs[nextCut % loadedImgs.length];
          const fadeAlpha = (sceneElapsed - (sceneMs - fadeMs)) / fadeMs;
          drawCameraCut(imgNext, nextCut, 0, fadeAlpha);
        }

        // Subtle animated atmospheric particles
        const sec = elapsed / 1000;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        for (const p of particles) {
          const px = ((p.x + sec * p.speed) % 1) * w;
          const py = ((p.y - sec * p.speed * 0.4 + 10) % 1) * h;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cinematic letterbox bars + bottom caption overlay
        ctx.fillStyle = 'rgba(2, 6, 18, 0.72)';
        ctx.fillRect(0, 0, w, 24);
        const grad = ctx.createLinearGradient(0, h - 78, 0, h);
        grad.addColorStop(0, 'rgba(5,8,22,0)');
        grad.addColorStop(1, 'rgba(5,8,22,0.88)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, h - 78, w, 78);

        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 13px Cairo, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`ChatEGY AI Cinema • لقطة ${cutIdx + 1}/${sceneCount}`, w - 16, h - 42);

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
