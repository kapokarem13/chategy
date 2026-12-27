import React, { useEffect, useRef } from 'react';

export default function Background3D() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // 3D Icosahedron vertices & edges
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

    // 3D Star/Particle field
    const particleCount = width < 700 ? 55 : 95;
    const particles = Array.from({ length: particleCount }, () => ({
      x: (Math.random() - 0.5) * 1400,
      y: (Math.random() - 0.5) * 900,
      z: Math.random() * 900 + 100,
      speed: Math.random() * 0.65 + 0.25,
      hue: Math.random() > 0.45 ? 192 : 272
    }));

    let angleY = 0;
    let angleX = 0;

    const project = (x, y, z, fov = 560) => {
      const scale = fov / (fov + z);
      return {
        x: width / 2 + x * scale,
        y: height / 2 + y * scale,
        scale
      };
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Subtle 3D perspective floor grid
      const horizonY = height * 0.66;
      const gridLines = 12;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
      ctx.lineWidth = 1;
      for (let i = -gridLines; i <= gridLines; i++) {
        const spread = i * (width / 10);
        ctx.beginPath();
        ctx.moveTo(width / 2 + spread * 0.14, horizonY);
        ctx.lineTo(width / 2 + spread * 1.45, height + 40);
        ctx.stroke();
      }
      for (let r = 1; r <= 7; r++) {
        const t = Math.pow(r / 7, 1.9);
        const y = horizonY + t * (height - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      // Floating 3D particles moving smoothly toward viewer
      for (const p of particles) {
        p.z -= p.speed;
        if (p.z < 40) {
          p.z = 980;
          p.x = (Math.random() - 0.5) * 1400;
          p.y = (Math.random() - 0.5) * 900;
        }
        const proj = project(p.x, p.y, p.z);
        if (proj.x < -20 || proj.x > width + 20 || proj.y < -20 || proj.y > height + 20) continue;
        const radius = Math.max(0.7, proj.scale * 2.4);
        const alpha = Math.min(0.65, proj.scale * 0.7);
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 92%, 72%, ${alpha})`;
        ctx.fill();
      }

      // Rotating 3D Icosahedron wireframe in background
      angleY += 0.0032;
      angleX += 0.0018;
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
        return project(x1 * radius3D, y2 * radius3D - height * 0.04, z2 * radius3D + 260, 620);
      });

      const grad = ctx.createLinearGradient(width * 0.25, height * 0.2, width * 0.75, height * 0.8);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.2)');
      grad.addColorStop(1, 'rgba(236, 72, 153, 0.16)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.25;
      for (const [a, b] of edges) {
        ctx.beginPath();
        ctx.moveTo(transformed[a].x, transformed[a].y);
        ctx.lineTo(transformed[b].x, transformed[b].y);
        ctx.stroke();
      }

      for (const pt of transformed) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1.8, pt.scale * 3.2), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div className="bg-3d-wrap" aria-hidden="true">
      <div className="aurora-orb orb-1" />
      <div className="aurora-orb orb-2" />
      <div className="aurora-orb orb-3" />
      <canvas ref={canvasRef} className="bg-3d-canvas" />
    </div>
  );
}
