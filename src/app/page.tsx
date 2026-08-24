"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Mode = "menu" | "playing" | "paused" | "gameover";
type Kind = "asteroid" | "enemy" | "boss" | "coin" | "shield" | "slow" | "rapid" | "bullet" | "enemyBullet" | "particle";
type Entity = { id: number; kind: Kind; x: number; y: number; vx: number; vy: number; r: number; hp?: number; maxHp?: number; life?: number; rot?: number; color?: string };
type Game = { w: number; h: number; ship: Entity; entities: Entity[]; particles: Entity[]; score: number; level: number; lives: number; combo: number; comboTimer: number; elapsed: number; spawn: number; shot: number; shake: number; slow: number; rapid: number; shield: number; bossActive: boolean; nextId: number };

const colors: Record<string, string> = { cyan: "#5cecff", pink: "#ff4fd8", gold: "#ffd166", violet: "#9d7cff", red: "#ff557f" };
const controlKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"]);

function createGame(w = 960, h = 600): Game {
  return { w, h, ship: { id: 0, kind: "enemy", x: w / 2, y: h - 86, vx: 0, vy: 0, r: 18 }, entities: [], particles: [], score: 0, level: 1, lives: 3, combo: 0, comboTimer: 0, elapsed: 0, spawn: 0, shot: 0, shake: 0, slow: 0, rapid: 0, shield: 0, bossActive: false, nextId: 1 };
}

const hit = (a: Entity, b: Entity) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game>(createGame());
  const keysRef = useRef(new Set<string>());
  const modeRef = useRef<Mode>("menu");
  const frameRef = useRef<number>(0);
  const lastRef = useRef(0);
  const [mode, setMode] = useState<Mode>("menu");
  const [hud, setHud] = useState({ score: 0, high: 0, lives: 3, level: 1, combo: 0, shield: 0, slow: 0, rapid: 0 });


  useEffect(() => {
    const stored = Number(window.localStorage.getItem("neon-drift-high-score") || 0);
    window.setTimeout(() => setHud((h) => ({ ...h, high: stored })), 0);
  }, []);

  const setGameMode = useCallback((next: Mode) => { modeRef.current = next; setMode(next); }, []);
  const addBurst = useCallback((g: Game, x: number, y: number, color: string, amount = 12) => {
    for (let i = 0; i < amount; i++) g.particles.push({ id: g.nextId++, kind: "particle", x, y, vx: (Math.random() - .5) * 220, vy: (Math.random() - .5) * 220, r: Math.random() * 2 + 1, life: .35 + Math.random() * .45, color });
  }, []);
  const startGame = useCallback(() => { gameRef.current = createGame(); setHud((h) => ({ ...h, score: 0, lives: 3, level: 1, combo: 0, shield: 0, slow: 0, rapid: 0 })); setGameMode("playing"); }, [setGameMode]);
  const togglePause = useCallback(() => { if (modeRef.current === "playing") setGameMode("paused"); else if (modeRef.current === "paused") setGameMode("playing"); }, [setGameMode]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (controlKeys.has(e.key)) { e.preventDefault(); keysRef.current.add(e.key.toLowerCase()); } if (e.key === "p" || e.key === "Escape") togglePause(); if (e.key === "Enter" && (modeRef.current === "menu" || modeRef.current === "gameover")) startGame(); };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [startGame, togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const resize = () => { const rect = canvas.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = rect.width * dpr; canvas.height = rect.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); gameRef.current.w = rect.width; gameRef.current.h = rect.height; };
    resize(); window.addEventListener("resize", resize);
    const spawn = (g: Game) => {
      const roll = Math.random(); const x = 34 + Math.random() * (g.w - 68); const speed = 70 + g.level * 13;
      if (g.elapsed > 14 && !g.bossActive && Math.floor(g.elapsed / 18) % 3 === 2 && Math.random() < .3) { g.bossActive = true; g.entities.push({ id: g.nextId++, kind: "boss", x: g.w / 2, y: -70, vx: 0, vy: 28, r: 46, hp: 18 + g.level * 4, maxHp: 18 + g.level * 4 }); return; }
      const kind: Kind = roll < .62 ? "asteroid" : "enemy"; g.entities.push({ id: g.nextId++, kind, x, y: -30, vx: (Math.random() - .5) * 50, vy: speed + Math.random() * 90, r: kind === "enemy" ? 16 : 14 + Math.random() * 14, rot: Math.random() * 6.2, hp: kind === "enemy" ? 2 : 1 });
    };
    const fire = (g: Game) => { const count = g.rapid > 0 ? 2 : 1; for (let i = 0; i < count; i++) g.entities.push({ id: g.nextId++, kind: "bullet", x: g.ship.x + (i ? 7 : -7), y: g.ship.y - 22, vx: i ? 32 : -32, vy: -470, r: 4, color: "cyan" }); };
    const addPickup = (g: Game, x: number, y: number) => { const types: Kind[] = ["coin", "coin", "shield", "slow", "rapid"]; const kind = types[Math.floor(Math.random() * types.length)]; g.entities.push({ id: g.nextId++, kind, x, y, vx: 0, vy: 68, r: 11, rot: 0 }); };
    const update = (now: number) => {
      const dt = Math.min((now - lastRef.current) / 1000 || 0, .035); lastRef.current = now; const g = gameRef.current;
      if (modeRef.current === "playing") {
        const timeScale = g.slow > 0 ? .48 : 1; const step = dt * timeScale; g.elapsed += step; g.level = 1 + Math.floor(g.score / 850); g.spawn -= step; g.shot -= dt; g.comboTimer -= dt; g.shake = Math.max(0, g.shake - dt * 5); g.slow = Math.max(0, g.slow - dt); g.rapid = Math.max(0, g.rapid - dt); g.shield = Math.max(0, g.shield - dt);
        const inputX = Number(keysRef.current.has("d") || keysRef.current.has("arrowright")) - Number(keysRef.current.has("a") || keysRef.current.has("arrowleft")); const inputY = Number(keysRef.current.has("s") || keysRef.current.has("arrowdown")) - Number(keysRef.current.has("w") || keysRef.current.has("arrowup"));
        g.ship.x = Math.max(28, Math.min(g.w - 28, g.ship.x + inputX * 285 * dt)); g.ship.y = Math.max(45, Math.min(g.h - 36, g.ship.y + inputY * 220 * dt));
        if (g.spawn <= 0) { spawn(g); g.spawn = Math.max(.26, .82 - g.level * .045); } if (g.shot <= 0) { fire(g); g.shot = g.rapid > 0 ? .14 : .3; }
        for (const e of g.entities) { e.x += e.vx * step; e.y += e.vy * step; e.rot = (e.rot || 0) + step * 2; if (e.kind === "enemy" && Math.random() < .012) g.entities.push({ id: g.nextId++, kind: "enemyBullet", x: e.x, y: e.y + 14, vx: (g.ship.x - e.x) * .15, vy: 180, r: 5, color: "pink" }); if (e.kind === "boss" && e.y > 94) { e.vx = Math.sin(g.elapsed) * 70; if (Math.random() < .025) g.entities.push({ id: g.nextId++, kind: "enemyBullet", x: e.x, y: e.y + 32, vx: (g.ship.x - e.x) * .2, vy: 190, r: 6, color: "pink" }); } }
        for (const p of g.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life = (p.life || 0) - dt; }
        const bullets = g.entities.filter((e) => e.kind === "bullet");
        for (const b of bullets) for (const e of g.entities) if ((e.kind === "asteroid" || e.kind === "enemy" || e.kind === "boss") && hit(b, e)) { b.y = -100; e.hp = (e.hp || 1) - 1; addBurst(g, b.x, b.y, e.kind === "boss" ? colors.pink : colors.cyan, 4); if ((e.hp || 0) <= 0) { e.y = g.h + 100; const points = e.kind === "boss" ? 1800 : e.kind === "enemy" ? 260 : 120; g.combo = g.comboTimer > 0 ? g.combo + 1 : 1; g.comboTimer = 2.7; g.score += points * Math.max(1, g.combo); g.shake = e.kind === "boss" ? 1 : .35; addBurst(g, e.x, e.y, e.kind === "boss" ? colors.pink : colors.gold, e.kind === "boss" ? 38 : 16); if (e.kind === "boss") { g.bossActive = false; g.lives = Math.min(3, g.lives + 1); } else if (Math.random() < .22) addPickup(g, e.x, e.y); } }
        for (const e of g.entities) { if (e.kind === "coin" || e.kind === "shield" || e.kind === "slow" || e.kind === "rapid") { if (hit(g.ship, e)) { if (e.kind === "coin") g.score += 80; if (e.kind === "shield") g.shield = 8; if (e.kind === "slow") g.slow = 7; if (e.kind === "rapid") g.rapid = 7; e.y = g.h + 100; addBurst(g, e.x, e.y, e.kind === "coin" ? colors.gold : colors.violet, 13); } } else if ((e.kind === "asteroid" || e.kind === "enemy" || e.kind === "boss" || e.kind === "enemyBullet") && hit(g.ship, e)) { e.y = g.h + 100; if (g.shield <= 0) { g.lives--; g.shake = .8; addBurst(g, g.ship.x, g.ship.y, colors.red, 25); if (g.lives <= 0) { const high = Math.max(g.score, Number(window.localStorage.getItem("neon-drift-high-score") || 0)); window.localStorage.setItem("neon-drift-high-score", String(high)); setHud((h) => ({ ...h, high })); setGameMode("gameover"); } } } }
        g.entities = g.entities.filter((e) => e.y < g.h + 90 && e.y > -130); g.particles = g.particles.filter((p) => (p.life || 0) > 0); setHud({ score: g.score, high: Math.max(g.score, Number(window.localStorage.getItem("neon-drift-high-score") || 0)), lives: g.lives, level: g.level, combo: g.combo, shield: g.shield, slow: g.slow, rapid: g.rapid });
      }
      render(g); frameRef.current = requestAnimationFrame(update);
    };
    const glow = (color: string) => { ctx.shadowColor = color; ctx.shadowBlur = 16; ctx.strokeStyle = color; ctx.fillStyle = color; };
    const render = (g: Game) => { const w = g.w, h = g.h; ctx.save(); if (g.shake > 0) ctx.translate((Math.random() - .5) * 10 * g.shake, (Math.random() - .5) * 10 * g.shake); ctx.fillStyle = "#070a19"; ctx.fillRect(-10, -10, w + 20, h + 20); ctx.shadowBlur = 0; for (let i = 0; i < 75; i++) { const x = (i * 137.5 + g.elapsed * (8 + i % 3 * 4)) % w, y = (i * 83.1 + g.elapsed * (18 + i % 4 * 7)) % h; ctx.fillStyle = i % 11 === 0 ? "#6d69ad" : "#24264b"; ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1); } ctx.strokeStyle = "rgba(92,236,255,.07)"; ctx.lineWidth = 1; for (let x = 0; x < w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); } for (let y = 0; y < h; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        for (const p of g.particles) { ctx.globalAlpha = Math.max(0, (p.life || 0) * 1.6); glow(p.color || colors.cyan); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); } ctx.globalAlpha = 1;
        for (const e of g.entities) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.rot || 0); if (e.kind === "bullet" || e.kind === "enemyBullet") { glow(e.color || colors.cyan); ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.28); ctx.fill(); ctx.restore(); continue; } if (e.kind === "coin") { glow(colors.gold); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.28); ctx.stroke(); ctx.fillStyle = colors.gold; ctx.font = "bold 12px sans-serif"; ctx.fillText("$", -4, 4); } else if (e.kind === "shield" || e.kind === "slow" || e.kind === "rapid") { const c = e.kind === "shield" ? colors.cyan : colors.violet; glow(c); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.28); ctx.stroke(); ctx.font = "bold 11px sans-serif"; ctx.fillStyle = c; ctx.fillText(e.kind === "shield" ? "S" : e.kind === "slow" ? "◷" : "R", -4, 4); } else if (e.kind === "boss") { glow(colors.pink); ctx.strokeStyle = colors.pink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-38, -19); ctx.lineTo(-17, -40); ctx.lineTo(0, -27); ctx.lineTo(17, -40); ctx.lineTo(38, -19); ctx.lineTo(25, 28); ctx.lineTo(0, 39); ctx.lineTo(-25, 28); ctx.closePath(); ctx.stroke(); ctx.fillStyle = "rgba(255,79,216,.15)"; ctx.fill(); ctx.fillStyle = colors.pink; ctx.fillRect(-22, 47, 44 * ((e.hp || 0) / (e.maxHp || 1)), 3); } else if (e.kind === "enemy") { glow(colors.pink); ctx.strokeStyle = colors.pink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(16, 14); ctx.lineTo(0, 8); ctx.lineTo(-16, 14); ctx.closePath(); ctx.stroke(); } else { glow(colors.gold); ctx.strokeStyle = colors.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-e.r, -e.r * .4); ctx.lineTo(-e.r * .6, -e.r); ctx.lineTo(e.r, -e.r * .55); ctx.lineTo(e.r * .55, e.r); ctx.lineTo(-e.r, e.r * .4); ctx.closePath(); ctx.stroke(); } ctx.restore(); }
        ctx.save(); ctx.translate(g.ship.x, g.ship.y); if (g.shield > 0) { glow(colors.cyan); ctx.globalAlpha = .35 + Math.sin(g.elapsed * 7) * .1; ctx.beginPath(); ctx.arc(0, 0, 31, 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1; } glow(colors.cyan); ctx.strokeStyle = colors.cyan; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(18, 19); ctx.lineTo(0, 12); ctx.lineTo(-18, 19); ctx.closePath(); ctx.stroke(); ctx.fillStyle = "rgba(92,236,255,.22)"; ctx.fill(); ctx.fillStyle = colors.pink; ctx.beginPath(); ctx.moveTo(-6, 17); ctx.lineTo(0, 30 + Math.random() * 7); ctx.lineTo(6, 17); ctx.fill(); ctx.restore(); ctx.restore(); };
    lastRef.current = performance.now(); frameRef.current = requestAnimationFrame(update);
    return () => { cancelAnimationFrame(frameRef.current); window.removeEventListener("resize", resize); };
  }, [addBurst, setGameMode]);

  const touch = (key: string, down: boolean) => { if (down) keysRef.current.add(key); else keysRef.current.delete(key); };
  return <main className="arcade-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">✦</span><div><p className="eyebrow">ORBITAL ARCADE · 07</p><h1>NEON DRIFT</h1></div></div><div className="top-actions"><span className="status-dot" /> SYSTEMS ONLINE <button className="icon-button" onClick={togglePause} aria-label="Pause or resume game">Ⅱ</button></div></header>
    <section className="game-layout"><aside className="side-panel left-panel"><p className="panel-kicker">MISSION STATUS</p><div className="stat-block"><span>SCORE</span><strong>{hud.score.toLocaleString()}</strong><small>HI {hud.high.toLocaleString()}</small></div><div className="stat-row"><span>LEVEL</span><strong>{String(hud.level).padStart(2, "0")}</strong></div><div className="stat-row"><span>COMBO</span><strong className="pink-text">{hud.combo > 1 ? `x${hud.combo}` : "—"}</strong></div><div className="lives"><span>LIVES</span><div>{[0, 1, 2].map((i) => <i className={i < hud.lives ? "life active" : "life"} key={i}>◆</i>)}</div></div><div className="objective"><span className="target-icon">◎</span><div><b>OBJECTIVE</b><small>Survive the drift.<br />Chase the high score.</small></div></div></aside>
      <div className="game-column"><div className="canvas-wrap"><canvas ref={canvasRef} aria-label="Neon Drift game canvas" /><div className="boss-warning" aria-hidden="true">⚠ BOSS INBOUND</div>{mode === "menu" && <div className="game-overlay menu-overlay"><span className="overlay-tag">SECTOR 07 · DEEP SPACE</span><h2>READY TO<br /><em>DRIFT?</em></h2><p>Dodge. Destroy. Dominate.</p><button className="primary-button" onClick={startGame}>LAUNCH MISSION <span>→</span></button><span className="hint">PRESS ENTER TO START</span></div>}{mode === "paused" && <div className="game-overlay"><span className="overlay-tag">SYSTEM HOLD</span><h2>PAUSED</h2><p>Your ship is safe in the drift.</p><button className="primary-button" onClick={togglePause}>RESUME <span>→</span></button></div>}{mode === "gameover" && <div className="game-overlay"><span className="overlay-tag danger">SIGNAL LOST</span><h2>GAME OVER</h2><p>Final score <strong>{hud.score.toLocaleString()}</strong> · Best <strong>{hud.high.toLocaleString()}</strong></p><button className="primary-button" onClick={startGame}>RESTART MISSION <span>↻</span></button></div>}</div><div className="mobile-controls" aria-label="Touch controls"><button onPointerDown={() => touch("w", true)} onPointerUp={() => touch("w", false)}>▲</button><div><button onPointerDown={() => touch("a", true)} onPointerUp={() => touch("a", false)}>◀</button><button onPointerDown={() => touch("s", true)} onPointerUp={() => touch("s", false)}>▼</button><button onPointerDown={() => touch("d", true)} onPointerUp={() => touch("d", false)}>▶</button></div></div><p className="control-note"><span>WASD / ARROWS</span> TO PILOT <i /> <span>SPACE</span> AUTO-FIRE <i /> <span>P</span> PAUSE</p></div>
      <aside className="side-panel right-panel"><p className="panel-kicker">ACTIVE MODULES</p><div className={`power-row ${hud.shield ? "is-active" : ""}`}><span className="power-icon cyan">✧</span><div><b>SHIELD</b><small>{hud.shield ? `${hud.shield.toFixed(1)}s remaining` : "Collect to activate"}</small></div><meter value={hud.shield} max="8" /></div><div className={`power-row ${hud.slow ? "is-active" : ""}`}><span className="power-icon violet">◷</span><div><b>TIME WARP</b><small>{hud.slow ? `${hud.slow.toFixed(1)}s remaining` : "Collect to activate"}</small></div><meter value={hud.slow} max="7" /></div><div className={`power-row ${hud.rapid ? "is-active" : ""}`}><span className="power-icon pink">ϟ</span><div><b>RAPID FIRE</b><small>{hud.rapid ? `${hud.rapid.toFixed(1)}s remaining` : "Collect to activate"}</small></div><meter value={hud.rapid} max="7" /></div><div className="legend"><p className="panel-kicker">DRIFT LOG</p><div><i className="legend-dot gold" /> + COINS <i className="legend-dot pink" /> HOSTILES</div><div><i className="legend-dot cyan" /> SHIELD <i className="legend-dot violet" /> POWER-UPS</div></div></aside></section>
    <footer><span>NEON DRIFT <b>v1.0.7</b></span><span>ALL SYSTEMS NOMINAL <i className="status-dot" /></span></footer>
  </main>;
}
