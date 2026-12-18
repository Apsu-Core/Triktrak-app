// Computertegenstander voor Tric Trac. Speelt alleen zetten die engine.js toestaat.
// Niveaus: makkelijk (willekeurig), normaal (beste zet per steen), moeilijk (beste reeks voor de hele worp, let op risico).
import { legalMoves, play, distOff, inHome, entryPoint, other, clone } from './engine.js';

export const LEVELS = { easy: 'Makkelijk', normal: 'Normaal', hard: 'Moeilijk' };

// Sleutelpunten (tip van de gebruiker): deze vakken zo lang mogelijk vasthouden met 2 of meer schijven
const KEY = new Set([1, 7, 12, 13, 18, 24]);
const KEY_BONUS = 6;

// Kans dat een losse schijf op afstand d (in ogen) geraakt wordt door één worp, ongeveer
const HIT = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3].map((n) => n / 36);

function key(s) {
  let k = s.reserve[1] + ',' + s.reserve[2] + ',' + s.bar[1] + ',' + s.bar[2] + ',' + s.off[1] + ',' + s.off[2] + '|';
  for (let i = 1; i <= 24; i++) k += s.board[i].owner * 16 + s.board[i].count + ',';
  return k + s.stage + s.current + s.queue.join('');
}

// Hoe ver een speler nog moet (alles naast het bord of op de bar telt als 25)
function pips(s, p) {
  let n = (s.reserve[p] + s.bar[p]) * 25;
  for (let i = 1; i <= 24; i++) if (s.board[i].owner === p) n += s.board[i].count * distOff(p, i);
  return n;
}

// Kans dat een losse schijf van p op punt t geraakt wordt door de tegenstander
function hitRisk(s, p, t) {
  const q = other(p);
  let r = 0;
  if (s.reserve[q] > 0 || s.bar[q] > 0) for (let d = 1; d <= 6; d++) if (entryPoint(q, d) === t) r += HIT[d];
  for (let i = 1; i <= 24; i++) {
    const c = s.board[i];
    if (c.owner !== q || inHome(q, i)) continue; // schijven in hun thuiszone lopen niet meer
    const d = q === 1 ? t - i : i - t;
    if (d >= 1 && d <= 12) r += HIT[d];
  }
  return Math.min(1, r);
}

// Waardering van een stand vanuit speler p: hoger is beter
export function evaluate(s, p, careful = true) {
  const q = other(p);
  if (s.stage === 'over') return s.winner === p ? 1e6 : -1e6;
  let v = (pips(s, q) - pips(s, p)) + 6 * (s.off[p] - s.off[q]);
  for (let i = 1; i <= 24; i++) {
    const c = s.board[i];
    if (c.owner === p && c.count >= 2) v += (inHome(p, i) ? 1.5 : 3) + (KEY.has(i) ? KEY_BONUS : 0); // gemaakte punten blokkeren
    else if (c.owner === p && c.count === 1 && KEY.has(i)) v += 1; // begin van een sleutelpunt
    if (c.owner === q && c.count >= 2 && KEY.has(i)) v -= KEY_BONUS / 2; // sleutelpunt van de ander zit dicht
    if (careful && c.owner === p && c.count === 1) {
      const progress = 25 - distOff(p, i); // zoveel ogen kwijt als hij geslagen wordt
      v -= hitRisk(s, p, i) * (progress + 4);
    }
  }
  return v;
}

// Alle zetten die de bot nu na elkaar doet, tot de worp op is of de beurt wisselt.
// rng: functie die 0..1 geeft (voor makkelijk en voor een beetje variatie)
export function chooseMoves(s0, level = 'normal', rng = Math.random) {
  const p = s0.current;
  const live = (s) => s.stage === 'move' && s.current === p;
  if (!live(s0)) return [];
  if (level === 'easy') {
    const out = []; let s = s0;
    while (live(s)) {
      const ms = legalMoves(s); if (!ms.length) break;
      const m = ms[Math.floor(rng() * ms.length)];
      out.push(m); s = play(s, m);
    }
    return out;
  }
  if (level === 'normal') {
    const out = []; let s = s0;
    while (live(s)) {
      const ms = legalMoves(s); if (!ms.length) break;
      let best = null, bv = -Infinity;
      for (const m of ms) { const v = evaluate(play(s, m), p, false) + rng() * 2; if (v > bv) { bv = v; best = m; } }
      out.push(best); s = play(s, best);
    }
    return out;
  }
  // moeilijk: zoek de beste reeks voor de hele worp (bundel van beste standen per stap)
  const BEAM = 120;
  let layer = [{ s: s0, moves: [] }], done = [];
  for (let step = 0; step < 10 && layer.length; step++) {
    const next = new Map();
    for (const n of layer) {
      if (!live(n.s)) { done.push(n); continue; }
      const ms = legalMoves(n.s);
      if (!ms.length) { done.push(n); continue; }
      for (const m of ms) {
        const t = play(n.s, m), k = key(t);
        if (!next.has(k)) next.set(k, { s: t, moves: [...n.moves, m] });
      }
    }
    layer = [...next.values()];
    if (layer.length > BEAM) layer = layer.map((n) => ({ n, v: evaluate(n.s, p) })).sort((a, b) => b.v - a.v).slice(0, BEAM).map((x) => x.n);
  }
  done.push(...layer);
  let best = null, bv = -Infinity;
  for (const n of done) { const v = evaluate(n.s, p) + rng() * 0.01; if (v > bv) { bv = v; best = n; } }
  return best ? best.moves : [];
}

// Eerste worp (mag tot 3 keer): neemt de bot deze worp aan? tries = hoeveelste worp (1 of 2)
export function acceptFirstRoll(s, level = 'normal', tries = 1) {
  if (level === 'easy') return true;
  const [a, b] = s.dice, special = a === b || (a + b === 3 && a !== b);
  if (special) return true;
  const need = level === 'hard' ? (tries === 1 ? 8 : 7) : 6;
  return a + b >= need;
}

export { pips };
