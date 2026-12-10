// Fundo interativo do login: rede de pontos ("constelação") que reage ao mouse. Claro, azul do UNIcidade, leve.
import { useEffect, useRef } from 'react';

export default function RedeFundo() {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext('2d');
    const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2563eb';
    let W = 0, H = 0, dpr = 1, pts = [], raf = 0;
    const mouse = { x: -9999, y: -9999 };
    const rgb = (() => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = cor; const h = c.fillStyle; return h.startsWith('#') ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : [37, 99, 235]; })();
    const rgba = (a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
    const montar = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(130, (W * H) / 11000));
      pts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35, r: 1.2 + Math.random() * 1.6 }));
    };
    const LIG = 130, MOUSE = 170;
    const quadro = () => {
      ctx.clearRect(0, 0, W, H);
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1;
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < MOUSE && d > 0) { const f = (1 - d / MOUSE) * 0.9; p.x += (dx / d) * f; p.y += (dy / d) * f; }
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < LIG) { ctx.strokeStyle = rgba(0.3 * (1 - d / LIG)); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        const dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (dm < MOUSE) { ctx.strokeStyle = rgba(0.55 * (1 - dm / MOUSE)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
        ctx.fillStyle = rgba(dm < MOUSE ? 0.9 : 0.55); ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
      if (!parado) raf = requestAnimationFrame(quadro);
    };
    const mover = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; if (parado) quadro(); };
    const sair = () => { mouse.x = mouse.y = -9999; };
    montar(); quadro();
    window.addEventListener('resize', montar); window.addEventListener('pointermove', mover); document.addEventListener('pointerleave', sair);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', montar); window.removeEventListener('pointermove', mover); document.removeEventListener('pointerleave', sair); };
  }, []);
  return <canvas ref={ref} className="rede-fundo" aria-hidden="true" />;
}
