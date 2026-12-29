import React, { useEffect, useRef } from 'react';

export default function Background3D() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let isMobile = window.innerWidth < 768;

    // Smooth 3D mouse parallax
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
      const scale = isMobile ? 0.8 : 1;
      width = canvas.width = Math.floor(window.innerWidth * scale);
      height = canvas.height = Math.floor(window.innerHeight * scale);
    };
    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });

    // Clouds (3D depth layers)
    const clouds = Array.from({ length: isMobile ? 5 : 8 }, (_, i) => ({
      x: (i / 8) * 1.3 - 0.15,
      y: 0.08 + Math.random() * 0.22,
      scale: 0.65 + Math.random() * 0.75,
      speed: 0.000018 + Math.random() * 0.000022,
      depth: 0.3 + Math.random() * 0.5
    }));

    // Flying Birds
    const birds = Array.from({ length: isMobile ? 5 : 9 }, () => ({
      x: Math.random(),
      y: 0.1 + Math.random() * 0.28,
      speed: 0.00014 + Math.random() * 0.00016,
      wingPhase: Math.random() * Math.PI * 2,
      wingSpeed: 0.011 + Math.random() * 0.006,
      size: 6 + Math.random() * 5,
      color: ['#ffffff', '#fef08a', '#bae6fd', '#fbcfe8'][Math.floor(Math.random() * 4)]
    }));

    // Colorful Butterflies
    const butterflyPalette = [
      ['#fb7185', '#fda4af'],
      ['#fbbf24', '#fef08a'],
      ['#c084fc', '#f0abfc'],
      ['#38bdf8', '#7dd3fc'],
      ['#fb923c', '#fed7aa']
    ];
    const butterflies = Array.from({ length: isMobile ? 7 : 14 }, () => {
      const colors = butterflyPalette[Math.floor(Math.random() * butterflyPalette.length)];
      return {
        x: Math.random(),
        y: 0.42 + Math.random() * 0.42,
        vx: (Math.random() - 0.5) * 0.00028,
        vy: (Math.random() - 0.5) * 0.00016,
        phase: Math.random() * Math.PI * 2,
        size: 5 + Math.random() * 5,
        c1: colors[0],
        c2: colors[1],
        depth: 0.6 + Math.random() * 0.7
      };
    });

    // Hopping Bunnies
    const bunnies = Array.from({ length: isMobile ? 3 : 5 }, (_, i) => ({
      x: 0.12 + i * 0.19 + Math.random() * 0.06,
      yBase: 0.77 + (i % 2) * 0.07,
      dir: Math.random() > 0.5 ? 1 : -1,
      speed: 0.00009 + Math.random() * 0.00007,
      hopPhase: Math.random() * Math.PI * 2,
      scale: 0.78 + Math.random() * 0.35,
      coat: i % 2 === 0 ? '#fffbeb' : '#fde68a'
    }));

    // Graceful Deer on mid hills
    const deers = Array.from({ length: isMobile ? 2 : 3 }, (_, i) => ({
      x: 0.18 + i * 0.3,
      yBase: 0.63 + (i % 2) * 0.04,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 0.000045 + Math.random() * 0.000025,
      walkPhase: Math.random() * Math.PI * 2,
      scale: 0.75 + i * 0.12
    }));

    // Happy Ducks on the pond
    const ducks = [
      { x: 0.68, y: 0.755, dir: 1, phase: 0, scale: 0.9 },
      { x: 0.74, y: 0.77, dir: -1, phase: 2.1, scale: 0.72 }
    ];

    // Flowers in the foreground meadow
    const flowerColors = ['#fb7185', '#facc15', '#f472b6', '#ffffff', '#c084fc', '#fb923c', '#38bdf8'];
    const flowers = Array.from({ length: isMobile ? 32 : 68 }, () => ({
      x: Math.random(),
      y: 0.69 + Math.random() * 0.28,
      size: 3.5 + Math.random() * 5,
      color: flowerColors[Math.floor(Math.random() * flowerColors.length)],
      swayOffset: Math.random() * Math.PI * 2
    }));

    // Floating 3D sunlit flower petals & sparkles
    const petals = Array.from({ length: isMobile ? 18 : 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.4 + Math.random() * 0.9,
      vx: 0.00005 + Math.random() * 0.00009,
      vy: 0.00004 + Math.random() * 0.00007,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.03,
      color: Math.random() > 0.4 ? 'rgba(255, 228, 230, 0.8)' : 'rgba(254, 240, 138, 0.8)'
    }));

    // Stylized 3D Trees
    const trees = [
      { x: 0.07, y: 0.62, scale: 1.05, blossom: false, depth: 0.55 },
      { x: 0.16, y: 0.66, scale: 1.25, blossom: true, depth: 0.72 },
      { x: 0.34, y: 0.59, scale: 0.78, blossom: false, depth: 0.4 },
      { x: 0.55, y: 0.6, scale: 0.82, blossom: true, depth: 0.45 },
      { x: 0.84, y: 0.64, scale: 1.18, blossom: false, depth: 0.68 },
      { x: 0.94, y: 0.68, scale: 1.35, blossom: true, depth: 0.82 }
    ];

    const drawCloud = (cx, cy, s) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.arc(24, -8, 30, 0, Math.PI * 2);
      ctx.arc(54, -2, 24, 0, Math.PI * 2);
      ctx.arc(-24, 4, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawTree = (tx, ty, s, blossom, time) => {
      const sway = Math.sin(time * 0.0012 + tx * 0.01) * 3.5 * s;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(s, s);

      // Soft ground shadow
      ctx.fillStyle = 'rgba(6, 78, 59, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk with 3D lighting
      const trunkGrad = ctx.createLinearGradient(-8, 0, 10, 0);
      trunkGrad.addColorStop(0, '#92400e');
      trunkGrad.addColorStop(0.5, '#b45309');
      trunkGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = trunkGrad;
      ctx.beginPath();
      ctx.moveTo(-9, 2);
      ctx.quadraticCurveTo(-5, -35, -6 + sway * 0.3, -64);
      ctx.lineTo(6 + sway * 0.3, -64);
      ctx.quadraticCurveTo(5, -35, 10, 2);
      ctx.closePath();
      ctx.fill();

      // Layered 3D foliage spheres
      const puffs = [
        { x: -24 + sway * 0.7, y: -74, r: 28 },
        { x: 24 + sway * 0.7, y: -72, r: 26 },
        { x: 0 + sway, y: -96, r: 34 },
        { x: -12 + sway * 0.85, y: -62, r: 24 },
        { x: 14 + sway * 0.85, y: -62, r: 24 }
      ];

      puffs.forEach((p) => {
        const g = ctx.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.15, p.x, p.y, p.r);
        if (blossom) {
          g.addColorStop(0, '#fbcfe8');
          g.addColorStop(0.55, '#f472b6');
          g.addColorStop(1, '#be185d');
        } else {
          g.addColorStop(0, '#86efac');
          g.addColorStop(0.5, '#22c55e');
          g.addColorStop(1, '#15803d');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    };

    const drawDeer = (dx, dy, dir, scale, walkPhase) => {
      const legSwing = Math.sin(walkPhase) * 6;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(dir * scale, scale);

      // Shadow
      ctx.fillStyle = 'rgba(6, 78, 59, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 22, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-10 + legSwing, 14);
      ctx.moveTo(-5, 0);
      ctx.lineTo(-5 - legSwing, 14);
      ctx.moveTo(9, 0);
      ctx.lineTo(9 - legSwing, 14);
      ctx.moveTo(13, 0);
      ctx.lineTo(13 + legSwing, 14);
      ctx.stroke();

      // Body
      const bodyGrad = ctx.createLinearGradient(0, -14, 0, 6);
      bodyGrad.addColorStop(0, '#f59e0b');
      bodyGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(1, -4, 17, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute white fawn spots
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(-5, -6, 1.8, 0, Math.PI * 2);
      ctx.arc(0, -8, 1.6, 0, Math.PI * 2);
      ctx.arc(5, -5, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy white tail
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(-16, -7, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Neck & Head
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(11, -7);
      ctx.lineTo(18, -22);
      ctx.lineTo(24, -19);
      ctx.lineTo(17, -2);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(23, -22, 8, 5.2, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Ears & cute antlers
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(18, -28, 2.5, 5.5, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(21, -26);
      ctx.lineTo(20, -35);
      ctx.moveTo(20, -31);
      ctx.lineTo(24, -34);
      ctx.stroke();

      // Eye & nose
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(25, -23, 1.3, 0, Math.PI * 2);
      ctx.arc(30.5, -21, 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawBunny = (bx, by, dir, scale, hopPhase, coat) => {
      const hop = Math.max(0, Math.sin(hopPhase)) * 14 * scale;
      ctx.save();
      ctx.translate(bx, by);

      // Ground shadow shrinks when jumping
      ctx.fillStyle = 'rgba(6, 78, 59, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 7 * scale, Math.max(6, 13 * scale - hop * 0.25), 3.8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, -hop);
      ctx.scale(dir * scale, scale);

      // Fluffy tail
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-11, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Body
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 8.5, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.beginPath();
      ctx.arc(9, -7, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Long ears
      ctx.beginPath();
      ctx.ellipse(6, -17, 2.4, 7.5, -0.2, 0, Math.PI * 2);
      ctx.ellipse(10, -17, 2.4, 7.5, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Pink inner ear
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.ellipse(10, -17, 1.1, 4.5, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Eye & rosy cheek
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(12, -8, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
      ctx.beginPath();
      ctx.arc(11.5, -5.2, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawDuck = (x, y, dir, scale, time, phase) => {
      const bob = Math.sin(time * 0.004 + phase) * 2;
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(dir * scale, scale);

      // Water ripple
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 5, 16, 4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Body
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.beginPath();
      ctx.arc(8, -8, 6, 0, Math.PI * 2);
      ctx.fill();

      // Orange beak
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(14.5, -7.5, 3.6, 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(10, -9, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawButterfly = (bf, time) => {
      const flap = Math.abs(Math.sin(time * 0.015 + bf.phase));
      const x = bf.x * width + mouseX * 26 * bf.depth;
      const y = bf.y * height + Math.sin(time * 0.004 + bf.phase) * 14 + mouseY * 14 * bf.depth;
      ctx.save();
      ctx.translate(x, y);

      const w = bf.size * (0.35 + flap * 0.85);
      ctx.fillStyle = bf.c1;
      ctx.beginPath();
      ctx.ellipse(-w * 0.65, -bf.size * 0.25, w * 0.7, bf.size * 0.6, -0.35, 0, Math.PI * 2);
      ctx.ellipse(w * 0.65, -bf.size * 0.25, w * 0.7, bf.size * 0.6, 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bf.c2;
      ctx.beginPath();
      ctx.ellipse(-w * 0.48, bf.size * 0.35, w * 0.5, bf.size * 0.42, 0.3, 0, Math.PI * 2);
      ctx.ellipse(w * 0.48, bf.size * 0.35, w * 0.5, bf.size * 0.42, -0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    let lastFrameTime = 0;
    const frameInterval = isMobile ? 33 : 20;

    const draw = (now) => {
      animId = requestAnimationFrame(draw);
      if (document.hidden || now - lastFrameTime < frameInterval) return;
      const dt = Math.min(48, now - lastFrameTime || 16);
      lastFrameTime = now;

      mouseX += (targetMouseX - mouseX) * 0.05;
      mouseY += (targetMouseY - mouseY) * 0.05;

      // 1. Cheerful Sunlit Spring Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.72);
      skyGrad.addColorStop(0, '#0284c7');
      skyGrad.addColorStop(0.35, '#38bdf8');
      skyGrad.addColorStop(0.72, '#7dd3fc');
      skyGrad.addColorStop(1, '#dcfce7');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Radiant Warm Sun with Soft Sunbeams
      const sunX = width * 0.8 + mouseX * -12;
      const sunY = height * 0.16 + mouseY * -8;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, Math.min(width, height) * 0.32);
      sunGlow.addColorStop(0, 'rgba(254, 249, 195, 0.98)');
      sunGlow.addColorStop(0.22, 'rgba(253, 224, 71, 0.65)');
      sunGlow.addColorStop(0.55, 'rgba(254, 240, 138, 0.18)');
      sunGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.min(width, height) * 0.32, 0, Math.PI * 2);
      ctx.fill();

      // 3. Drifting 3D Fluffy Clouds
      clouds.forEach((c) => {
        c.x += c.speed * dt;
        if (c.x > 1.2) c.x = -0.2;
        drawCloud(
          c.x * width + mouseX * -18 * c.depth,
          c.y * height + mouseY * -8 * c.depth,
          c.scale * (isMobile ? 0.75 : 1)
        );
      });

      // 4. Flying Birds across the sky
      birds.forEach((b) => {
        b.x += b.speed * dt;
        if (b.x > 1.1) {
          b.x = -0.1;
          b.y = 0.09 + Math.random() * 0.25;
        }
        const bx = b.x * width;
        const by = b.y * height + Math.sin(now * 0.003 + b.wingPhase) * 8;
        const wingY = Math.sin(now * b.wingSpeed + b.wingPhase) * b.size * 0.65;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - b.size, by + wingY);
        ctx.quadraticCurveTo(bx - b.size * 0.35, by - Math.abs(wingY) * 0.6, bx, by);
        ctx.quadraticCurveTo(bx + b.size * 0.35, by - Math.abs(wingY) * 0.6, bx + b.size, by + wingY);
        ctx.stroke();
      });

      // 5. Distant Soft Emerald Mountains (Parallax Layer 1)
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(-40, height);
      for (let x = -40; x <= width + 40; x += 60) {
        const y = height * 0.56 + Math.sin(x * 0.0038 + 0.6) * 34 + mouseY * 6;
        ctx.lineTo(x + mouseX * 10, y);
      }
      ctx.lineTo(width + 40, height);
      ctx.closePath();
      ctx.fill();

      // 6. Mid Sunlit Spring Hills (Parallax Layer 2)
      const hill2Grad = ctx.createLinearGradient(0, height * 0.54, 0, height * 0.85);
      hill2Grad.addColorStop(0, '#4ade80');
      hill2Grad.addColorStop(1, '#16a34a');
      ctx.fillStyle = hill2Grad;
      ctx.beginPath();
      ctx.moveTo(-50, height);
      for (let x = -50; x <= width + 50; x += 50) {
        const y = height * 0.62 + Math.sin(x * 0.0048 + 2.4) * 28 + mouseY * 12;
        ctx.lineTo(x + mouseX * 18, y);
      }
      ctx.lineTo(width + 50, height);
      ctx.closePath();
      ctx.fill();

      // Back Trees
      trees.filter((t) => t.depth < 0.6).forEach((t) => {
        drawTree(t.x * width + mouseX * 20 * t.depth, t.y * height + mouseY * 10 * t.depth, t.scale, t.blossom, now);
      });

      // Graceful Deer walking on mid hills
      deers.forEach((d) => {
        d.x += d.dir * d.speed * dt;
        d.walkPhase += dt * 0.007;
        if (d.x > 0.94) d.dir = -1;
        if (d.x < 0.06) d.dir = 1;
        drawDeer(
          d.x * width + mouseX * 20,
          d.yBase * height + Math.sin(d.x * 10) * 6 + mouseY * 12,
          d.dir,
          d.scale * (isMobile ? 0.78 : 1),
          d.walkPhase
        );
      });

      // 7. Foreground Lush Meadow (Parallax Layer 3)
      const meadowGrad = ctx.createLinearGradient(0, height * 0.66, 0, height);
      meadowGrad.addColorStop(0, '#22c55e');
      meadowGrad.addColorStop(0.5, '#16a34a');
      meadowGrad.addColorStop(1, '#065f46');
      ctx.fillStyle = meadowGrad;
      ctx.beginPath();
      ctx.moveTo(-60, height);
      for (let x = -60; x <= width + 60; x += 45) {
        const y = height * 0.7 + Math.sin(x * 0.004 + 4.8) * 20 + mouseY * 18;
        ctx.lineTo(x + mouseX * 28, y);
      }
      ctx.lineTo(width + 60, height);
      ctx.closePath();
      ctx.fill();

      // 8. Sparkling Turquoise Garden Pond + Lily Pads + Ducks
      const pondX = width * 0.71 + mouseX * 26;
      const pondY = height * 0.77 + mouseY * 18;
      const pondRx = Math.min(width * 0.16, 175);
      const pondRy = Math.min(height * 0.055, 44);
      const pondGrad = ctx.createRadialGradient(pondX - pondRx * 0.2, pondY - 6, 8, pondX, pondY, pondRx);
      pondGrad.addColorStop(0, '#67e8f9');
      pondGrad.addColorStop(0.6, '#06b6d4');
      pondGrad.addColorStop(1, '#0e7490');
      ctx.fillStyle = pondGrad;
      ctx.beginPath();
      ctx.ellipse(pondX, pondY, pondRx, pondRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pond shimmer highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pondX - 18, pondY - 4, pondRx * 0.45, pondRy * 0.35, 0, 0.2, 2.3);
      ctx.stroke();

      // Ducks swimming gently on the pond
      ducks.forEach((dk) => {
        dk.x += dk.dir * 0.000018 * dt;
        if (dk.x > 0.77) dk.dir = -1;
        if (dk.x < 0.64) dk.dir = 1;
        drawDuck(
          dk.x * width + mouseX * 26,
          dk.y * height + mouseY * 18,
          dk.dir,
          dk.scale * (isMobile ? 0.75 : 1),
          now,
          dk.phase
        );
      });

      // Foreground Trees
      trees.filter((t) => t.depth >= 0.6).forEach((t) => {
        drawTree(t.x * width + mouseX * 28 * t.depth, t.y * height + mouseY * 14 * t.depth, t.scale, t.blossom, now);
      });

      // 9. Blooming Colorful Wildflowers
      flowers.forEach((f) => {
        const sway = Math.sin(now * 0.0025 + f.swayOffset) * 3;
        const fx = f.x * width + mouseX * 30 + sway;
        const fy = f.y * height + mouseY * 20;
        // Skip flowers on top of the pond
        const pdx = (fx - pondX) / (pondRx * 1.05);
        const pdy = (fy - pondY) / (pondRy * 1.15);
        if (pdx * pdx + pdy * pdy < 1) return;

        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.24, 0, Math.PI * 2);
        ctx.fill();
      });

      // 10. Playful Hopping Bunnies
      bunnies.forEach((bn) => {
        bn.x += bn.dir * bn.speed * dt;
        bn.hopPhase += dt * 0.0085;
        if (bn.x > 0.92) bn.dir = -1;
        if (bn.x < 0.08) bn.dir = 1;
        drawBunny(
          bn.x * width + mouseX * 32,
          bn.yBase * height + mouseY * 22,
          bn.dir,
          bn.scale * (isMobile ? 0.78 : 1),
          bn.hopPhase,
          bn.coat
        );
      });

      // 11. Fluttering Colorful Butterflies
      butterflies.forEach((bf) => {
        bf.x += bf.vx * dt;
        bf.y += bf.vy * dt;
        if (bf.x < -0.05) bf.x = 1.05;
        if (bf.x > 1.05) bf.x = -0.05;
        if (bf.y < 0.35 || bf.y > 0.88) bf.vy *= -1;
        drawButterfly(bf, now);
      });

      // 12. Floating 3D Sunlit Petals & Golden Pollen Sparkles
      petals.forEach((p) => {
        p.x += p.vx * dt * p.z;
        p.y += p.vy * dt * p.z;
        p.rot += p.vRot;
        if (p.x > 1.05) p.x = -0.05;
        if (p.y > 1.05) p.y = -0.05;
        const px = p.x * width + mouseX * 34 * p.z;
        const py = p.y * height + mouseY * 20 * p.z;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4 * p.z, 2.2 * p.z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Subtle atmospheric soft veil so foreground chat UI stays effortless to read
      const veilGrad = ctx.createLinearGradient(0, 0, 0, height);
      veilGrad.addColorStop(0, 'rgba(6, 28, 44, 0.28)');
      veilGrad.addColorStop(0.55, 'rgba(6, 36, 34, 0.22)');
      veilGrad.addColorStop(1, 'rgba(4, 24, 22, 0.34)');
      ctx.fillStyle = veilGrad;
      ctx.fillRect(0, 0, width, height);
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
      <canvas ref={canvasRef} className="bg-3d-canvas" />
    </div>
  );
}
