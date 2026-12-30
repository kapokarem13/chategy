import React, { useEffect, useRef } from 'react';

export default function Background3D() {
  const photoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const isTouchOrSmall =
      window.innerWidth <= 820 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (isTouchOrSmall) {
      // Zero-overhead static photorealistic garden on mobile -> buttery 60fps!
      return undefined;
    }

    const canvas = canvasRef.current;
    const photoEl = photoRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    let animId = 0;
    let width = 0;
    let height = 0;
    let isMobile = false;

    let targetMouseX = 0;
    let targetMouseY = 0;
    let mouseX = 0;
    let mouseY = 0;

    const handleMouseMove = (e) => {
      if (isMobile) return;
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    const handleResize = () => {
      isMobile = window.innerWidth < 768;
      const scale = isMobile ? 0.75 : 1;
      width = canvas.width = Math.floor(window.innerWidth * scale);
      height = canvas.height = Math.floor(window.innerHeight * scale);
    };
    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });

    // Drifting sunlit cherry blossom petals
    const petals = Array.from({ length: isMobile ? 16 : 32 }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.45 + Math.random() * 0.9,
      vx: -0.000045 - Math.random() * 0.000075,
      vy: 0.000035 + Math.random() * 0.000055,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.035,
      sway: Math.random() * Math.PI * 2,
      color: Math.random() > 0.25 ? 'rgba(255, 214, 229, 0.85)' : 'rgba(255, 245, 214, 0.82)'
    }));

    // Warm golden sunlit bokeh motes
    const motes = Array.from({ length: isMobile ? 18 : 36 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 4,
      vx: (Math.random() - 0.5) * 0.00003,
      vy: -0.000018 - Math.random() * 0.00003,
      phase: Math.random() * Math.PI * 2
    }));

    // Delicate living butterflies
    const butterflyColors = [
      ['#fb923c', '#fde047'],
      ['#f472b6', '#fbcfe8'],
      ['#38bdf8', '#bae6fd'],
      ['#facc15', '#fef9c3']
    ];
    const butterflies = Array.from({ length: isMobile ? 4 : 8 }, () => {
      const c = butterflyColors[Math.floor(Math.random() * butterflyColors.length)];
      return {
        x: Math.random(),
        y: 0.35 + Math.random() * 0.52,
        vx: (Math.random() - 0.5) * 0.00022,
        vy: (Math.random() - 0.5) * 0.00014,
        phase: Math.random() * Math.PI * 2,
        size: 4.5 + Math.random() * 4,
        c1: c[0],
        c2: c[1]
      };
    });

    // Pond water glints (aligned with the turquoise pond region in the photo)
    const glints = Array.from({ length: isMobile ? 10 : 22 }, () => ({
      x: 0.44 + Math.random() * 0.48,
      y: 0.54 + Math.random() * 0.16,
      phase: Math.random() * Math.PI * 2,
      speed: 0.002 + Math.random() * 0.003,
      len: 8 + Math.random() * 18
    }));

    let lastFrameTime = 0;
    const frameInterval = isMobile ? 33 : 20;

    const draw = (now) => {
      animId = requestAnimationFrame(draw);
      if (document.hidden || now - lastFrameTime < frameInterval) return;
      const dt = Math.min(48, now - lastFrameTime || 16);
      lastFrameTime = now;

      mouseX += (targetMouseX - mouseX) * 0.045;
      mouseY += (targetMouseY - mouseY) * 0.045;

      // Apply smooth real-time 3D perspective parallax + gentle breathing motion to the photorealistic garden
      if (photoEl) {
        const breathe = 1.07 + Math.sin(now * 0.00035) * 0.015;
        const panX = -mouseX * 18 + Math.sin(now * 0.00022) * 8;
        const panY = -mouseY * 11 + Math.cos(now * 0.00018) * 4;
        const rotY = mouseX * 1.8;
        const rotX = -mouseY * 1.2;
        photoEl.style.transform = `perspective(1200px) translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${breathe.toFixed(4)})`;
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Volumetric Golden Sunbeams drifting from top-right through the cherry blossoms
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const rayAngle = 0.42 + i * 0.16 + Math.sin(now * 0.0004 + i) * 0.04;
        const startX = width * (0.86 - i * 0.06) + mouseX * -14;
        const startY = -height * 0.05;
        const endX = startX - Math.sin(rayAngle) * height * 1.15;
        const endY = height * 0.92;
        const grad = ctx.createLinearGradient(startX, startY, endX, endY);
        const alpha = 0.09 + Math.sin(now * 0.0008 + i * 1.7) * 0.035;
        grad.addColorStop(0, `rgba(255, 244, 196, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(254, 240, 138, ${(alpha * 0.45).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(startX - 30, startY);
        ctx.lineTo(startX + 45, startY);
        ctx.lineTo(endX + 130, endY);
        ctx.lineTo(endX - 90, endY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 2. Subtle Shimmering Sunlight Glints on the Garden Pond
      glints.forEach((g) => {
        const pulse = Math.max(0, Math.sin(now * g.speed + g.phase));
        if (pulse < 0.25) return;
        const gx = g.x * width - mouseX * 14;
        const gy = g.y * height - mouseY * 8;
        ctx.strokeStyle = `rgba(255, 255, 240, ${(pulse * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gx - g.len * 0.5, gy);
        ctx.lineTo(gx + g.len * 0.5, gy);
        ctx.stroke();
      });

      // 3. Warm Floating Golden Bokeh Motes
      motes.forEach((m) => {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        if (m.x < -0.05) m.x = 1.05;
        if (m.x > 1.05) m.x = -0.05;
        const alpha = 0.22 + Math.sin(now * 0.002 + m.phase) * 0.2;
        const mx = m.x * width - mouseX * 22;
        const my = m.y * height - mouseY * 14;
        const radGrad = ctx.createRadialGradient(mx, my, 0, mx, my, m.r * 2.2);
        radGrad.addColorStop(0, `rgba(255, 251, 214, ${Math.max(0.05, alpha).toFixed(3)})`);
        radGrad.addColorStop(1, 'rgba(255, 251, 214, 0)');
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.arc(mx, my, m.r * 2.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // 4. Floating Sakura Petals in 3D Depth
      petals.forEach((p) => {
        p.x += p.vx * dt * p.z;
        p.y += p.vy * dt * p.z;
        p.rot += p.vRot;
        if (p.x < -0.06) p.x = 1.06;
        if (p.y > 1.06) {
          p.y = -0.06;
          p.x = 0.2 + Math.random() * 0.9;
        }
        const px = p.x * width + Math.sin(now * 0.002 + p.sway) * 14 - mouseX * 28 * p.z;
        const py = p.y * height - mouseY * 16 * p.z;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.2 * p.z, 2.3 * p.z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 5. Delicate Living Butterflies Fluttering in the Sunlight
      butterflies.forEach((bf) => {
        bf.x += bf.vx * dt;
        bf.y += bf.vy * dt;
        if (bf.x < -0.05) bf.x = 1.05;
        if (bf.x > 1.05) bf.x = -0.05;
        if (bf.y < 0.3 || bf.y > 0.9) bf.vy *= -1;
        const flap = Math.abs(Math.sin(now * 0.016 + bf.phase));
        const bx = bf.x * width - mouseX * 24;
        const by = bf.y * height + Math.sin(now * 0.004 + bf.phase) * 12 - mouseY * 14;
        ctx.save();
        ctx.translate(bx, by);
        const w = bf.size * (0.3 + flap * 0.85);
        ctx.fillStyle = bf.c1;
        ctx.beginPath();
        ctx.ellipse(-w * 0.6, -bf.size * 0.2, w * 0.65, bf.size * 0.55, -0.35, 0, Math.PI * 2);
        ctx.ellipse(w * 0.6, -bf.size * 0.2, w * 0.65, bf.size * 0.55, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bf.c2;
        ctx.beginPath();
        ctx.ellipse(-w * 0.45, bf.size * 0.32, w * 0.45, bf.size * 0.38, 0.3, 0, Math.PI * 2);
        ctx.ellipse(w * 0.45, bf.size * 0.32, w * 0.45, bf.size * 0.38, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <div className="bg-3d-wrap" aria-hidden="true">
      <div
        ref={photoRef}
        className="bg-3d-garden-photo"
        style={{ backgroundImage: 'url(/garden-bg.jpg)' }}
      />
      <div className="bg-3d-garden-veil" />
      <canvas ref={canvasRef} className="bg-3d-canvas" />
    </div>
  );
}
