import React, { useEffect, useRef, useState } from 'react';
import { themeColor, useTheme } from '../lib/theme';
import { Hud, Overlay, useBest } from './ui';

type Kind = 'meteor' | 'star' | 'shield';
interface Item { kind: Kind; x: number; y: number; r: number; vx: number; vy: number; angle: number; spin: number; shape: number[] }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }

const SHIP = 13;
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};
const random = (min: number, max: number) => min + Math.random() * (max - min);

function starPath(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  ctx.closePath();
}

export default function Meteors() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0); // 0 = not started yet
  const [over, setOver] = useState(false);
  const [score, setScore] = useState(0);
  const [best, submit] = useBest('meteors');
  const theme = useTheme((s) => s.theme);
  const colors = useRef<Record<'ink' | 'faint' | 'muted' | 'accent' | 'gold' | 'raised', string>>(null!);

  useEffect(() => {
    colors.current = {
      ink: themeColor('--color-ink'), faint: themeColor('--color-faint'), muted: themeColor('--color-muted'), accent: themeColor('--color-cyan'),
      gold: themeColor('--color-gold'), raised: themeColor('--color-raised'),
    };
  }, [theme]);

  useEffect(() => {
    if (!run) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let width = 0, height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const ship = { x: width / 2, y: height * 0.8, tilt: 0 };
    let target: { x: number; y: number } | null = null;
    const held = new Set<string>();
    let items: Item[] = [];
    let sparks: Spark[] = [];
    const dust = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), z: random(0.2, 1) }));
    let time = 0, points = 0, shown = 0, shield = false, safeUntil = 0;
    let nextMeteor = 0.6, nextStar = 0.4, nextShield = 14;
    let last = performance.now();
    let frame = 0;

    const spawn = (kind: Kind) => {
      const speed = Math.min(1 + time / 45, 2.6);
      const r = kind === 'meteor' ? random(12, 30) : kind === 'star' ? 10 : 12;
      items.push({
        kind, r, x: random(r, width - r), y: -r,
        vx: kind === 'meteor' ? random(-35, 35) * speed : 0,
        vy: kind === 'meteor' ? random(110, 190) * speed : 105,
        angle: random(0, 6), spin: random(-2, 2),
        shape: Array.from({ length: 9 }, () => random(0.78, 1.08)),
      });
    };
    const burst = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const a = random(0, Math.PI * 2), v = random(30, 200);
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: random(0.3, 0.8), color });
      }
    };

    const update = (dt: number): boolean => {
      time += dt;
      points += dt; // a point for every second alive

      const before = ship.x;
      let dx = 0, dy = 0;
      for (const key of held) { dx += KEYS[key][0]; dy += KEYS[key][1]; }
      if (dx || dy) {
        target = null;
        const length = Math.hypot(dx, dy);
        ship.x += (dx / length) * 380 * dt;
        ship.y += (dy / length) * 380 * dt;
      } else if (target) {
        const ease = 1 - Math.exp(-14 * dt);
        ship.x += (target.x - ship.x) * ease;
        ship.y += (target.y - ship.y) * ease;
      }
      ship.x = Math.min(width - SHIP, Math.max(SHIP, ship.x));
      ship.y = Math.min(height - SHIP, Math.max(SHIP, ship.y));
      ship.tilt += (Math.max(-0.5, Math.min(0.5, (ship.x - before) * 0.06)) - ship.tilt) * 0.2;

      // Wider boards get more meteors, so the difficulty is the same on a phone
      if (time > nextMeteor) { spawn('meteor'); nextMeteor = time + (Math.max(0.2, 0.75 - time / 110) * 700) / Math.max(width, 320); }
      if (time > nextStar) { spawn('star'); nextStar = time + random(0.6, 1.3); }
      if (time > nextShield) { spawn('shield'); nextShield = time + random(16, 24); }

      let hit = false;
      items = items.filter((it) => {
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.angle += it.spin * dt;
        const reach = it.kind === 'meteor' ? it.r * 0.85 + SHIP * 0.7 : it.r + SHIP + 4;
        if (Math.hypot(it.x - ship.x, it.y - ship.y) < reach) {
          if (it.kind === 'star') { points += 10; burst(it.x, it.y, colors.current.gold, 10); return false; }
          if (it.kind === 'shield') { shield = true; burst(it.x, it.y, colors.current.accent, 14); return false; }
          if (time < safeUntil) return true;
          if (shield) { shield = false; safeUntil = time + 1; burst(it.x, it.y, colors.current.accent, 24); return false; }
          hit = true;
        }
        return it.y < height + it.r;
      });
      sparks = sparks.filter((s) => {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        return (s.life -= dt) > 0;
      });
      return hit;
    };

    const draw = (alive: boolean) => {
      const c = colors.current;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = c.faint;
      for (const d of dust) {
        const y = ((d.y * height + time * 60 * d.z) % height);
        ctx.globalAlpha = d.z * 0.8;
        ctx.fillRect(d.x * width, y, 1.5 * d.z + 0.5, 1.5 * d.z + 0.5);
      }
      ctx.globalAlpha = 1;
      for (const it of items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        if (it.kind === 'meteor') {
          ctx.rotate(it.angle);
          ctx.beginPath();
          it.shape.forEach((k, i) => {
            const a = (i / it.shape.length) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * it.r * k, Math.sin(a) * it.r * k);
          });
          ctx.closePath();
          ctx.fillStyle = c.raised;
          ctx.strokeStyle = c.muted;
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
        } else if (it.kind === 'star') {
          ctx.rotate(it.angle * 0.3);
          starPath(ctx, it.r);
          ctx.fillStyle = c.gold;
          ctx.fill();
        } else {
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, it.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = c.accent;
          ctx.beginPath();
          ctx.arc(0, 0, it.r * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      for (const s of sparks) {
        ctx.globalAlpha = Math.min(1, s.life * 2);
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      }
      ctx.globalAlpha = 1;
      if (!alive) return;
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.tilt);
      if (time < safeUntil) ctx.globalAlpha = 0.45;
      ctx.fillStyle = c.gold;
      ctx.beginPath();
      ctx.moveTo(-5, SHIP * 0.7);
      ctx.lineTo(0, SHIP + random(5, 13));
      ctx.lineTo(5, SHIP * 0.7);
      ctx.fill();
      ctx.fillStyle = c.ink;
      ctx.beginPath();
      ctx.moveTo(0, -SHIP * 1.3);
      ctx.lineTo(SHIP, SHIP);
      ctx.lineTo(0, SHIP * 0.55);
      ctx.lineTo(-SHIP, SHIP);
      ctx.closePath();
      ctx.fill();
      if (shield) {
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, SHIP * 1.8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    };

    const loop = (now: number) => {
      // Capped, so nothing jumps after the tab was in the background
      const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
      last = now;
      const hit = update(dt);
      if (Math.floor(points) !== shown) { shown = Math.floor(points); setScore(shown); }
      if (hit) {
        burst(ship.x, ship.y, colors.current.gold, 30);
        draw(false);
        submit(shown);
        setOver(true);
        return;
      }
      draw(true);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      // A finger would hide the ship, so it flies above the touch
      target = { x: e.clientX - rect.left, y: e.clientY - rect.top - (e.pointerType === 'touch' ? 50 : 0) };
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      held.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);
    const onBlur = () => held.clear();
    canvas.addEventListener('pointerdown', onPointer);
    canvas.addEventListener('pointermove', onPointer);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointer);
      canvas.removeEventListener('pointermove', onPointer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [run, submit]);

  const start = () => {
    setScore(0);
    setOver(false);
    setRun((n) => n + 1);
  };

  return (
    <div>
      <Hud stats={[['Точки', score], ['Рекорд', best ?? 0]]} />
      <div className="relative card overflow-hidden h-[min(68svh,560px)]">
        <canvas ref={canvasRef} className="block w-full h-full touch-none" role="img" aria-label="Игрално поле: кораб, метеорити и звезди" />
        {run === 0 && <Overlay title="Нямам стюардеса за съжаление, ако си такава, какво чакаш, коте ;)" action="Старт" onAction={start} />}
        {over && <Overlay title={`${score} точки`} text={score > 0 && score === best ? 'Това е рекордът ти.' : `Рекордът ти е ${best ?? 0}.`} action="Още веднъж" onAction={start} />}
      </div>
    </div>
  );
}
