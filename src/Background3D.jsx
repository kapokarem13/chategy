import React, { useEffect, useRef } from 'react';

export default function Background3D() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let isMobile = window.innerWidth < 768;

    const handleResize = () => {
      isMobile = window.innerWidth < 768;
      // Render at 0.75x on mobile for ultra-light GPU usage while staying crisp
      const scale = isMobile ? 0.75 : 1;
      width = canvas.width = Math.floor(window.innerWidth * scale);
      height = canvas.height = Math.floor(window.innerHeight * scale);
    };
    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });

    const phi = (1 + Math.sqrt(5)) / 2;
    const rawVerts = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
    ].map(([x, y, z]) => {
      const len = Math.hypot(x, y, z);
      return [x / len, y / len, z / len];
    });

    const edges = [];
    for (let i = 0; i < rawVerts.length; i++) {
      for (let j = i + 1; j < rawVerts.length; j++) {
        const d = Math.hypot(
          rawVerts[i][0] - rawVerts[j][0],
          rawVerts[i][1] - rawVerts[j][1],
          rawVerts[i][2] - rawVerts[j][2]
        );
        if (d < 1.15) edges.push([i, j]);
      }
    }

    const particleCount = isMobile ? 28 : 55;
    const particles = Array.from({ length: particleCount }, () => ({
      x: (Math.random() - 0.5) * 1200,
      y: (Math.random() - 0.5) * 800,
      z: Math.random() * 900 + 100,
      speed: Math.random() * 0.6 + 0.25,
      color: Math.random() > 0.45 ? 'rgba(103, 232, 249, 0.5)' : 'rgba(192, 132, 252, 0.45)'
    }));

    let angleY = 0;
    let angleX = 0;
    let lastFrameTime = 0;
    const frameInterval = isMobile ? 33 : 20; // ~30fps on mobile, ~50fps desktop

    const project = (x, y, z, fov = 540) => {
      const s = fov / (fov + z);
      return {
        x: width * 0.5 + x * s,
        y: height * 0.5 + y * s,
        scale: s
      };
    };

    const draw = (now) => {
      animId = requestAnimationFrame(draw);
      if (document.hidden || now - lastFrameTime < frameInterval) return;
      lastFrameTime = now;

      ctx.clearRect(0, 0, width, height);

      // Lightweight 3D perspective floor grid
      const horizonY = height * 0.68;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const cols = isMobile ? 6 : 10;
      for (let i = -cols; i <= cols; i++) {
        const spread = i * (width / 8);
        ctx.moveTo(width * 0.5 + spread * 0.14, horizonY);
        ctx.lineTo(width * 0.5 + spread * 1.4, height + 20);
      }
      for (let r = 1; r <= 5; r++) {
        const t = Math.pow(r / 5, 1.9);
        const y = horizonY + t * (height - horizonY);
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 3D particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.z -= p.speed;
        if (p.z < 50) {
          p.z = 950;
          p.x = (Math.random() - 0.5) * 1200;
          p.y = (Math.random() - 0.5) * 800;
        }
        const proj = project(p.x, p.y, p.z);
        if (proj.x < 0 || proj.x > width || proj.y < 0 || proj.y > height) continue;
        const size = Math.max(1.2, proj.scale * 2.8);
        ctx.fillStyle = p.color;
        ctx.fillRect(proj.x, proj.y, size, size);
      }

      // Rotating 3D Icosahedron wireframe
      angleY += 0.004;
      angleX += 0.002;
      const radius3D = Math.min(width, height) * 0.27;
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);
      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);

      const transformed = rawVerts.map(([vx, vy, vz]) => {
        const x1 = vx * cosY - vz * sinY;
        const z1 = vz * cosY + vx * sinY;
        const y2 = vy * cosX - z1 * sinX;
        const z2 = z1 * cosX + vy * sinX;
        return project(x1 * radius3D, y2 * radius3D - height * 0.04, z2 * radius3D + 260, 600);
      });

      ctx.strokeStyle = 'rgba(99, 179, 255, 0.2)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < edges.length; i++) {
        const [a, b] = edges[i];
        ctx.moveTo(transformed[a].x, transformed[a].y);
        ctx.lineTo(transformed[b].x, transformed[b].y);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(125, 211, 252, 0.5)';
      for (let i = 0; i < transformed.length; i++) {
        const pt = transformed[i];
        const r = Math.max(1.8, pt.scale * 3);
        ctx.fillRect(pt.x - r * 0.5, pt.y - r * 0.5, r, r);
      }
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div className="bg-3d-wrap" aria-hidden="true">
      <canvas ref={canvasRef} className="bg-3d-canvas" />
    </div>
  );
}
