// Oefenlessen: vaste standen met vaste stenen. Speler 1 (wit) is altijd aan zet.
// Elke les: titel, opdracht (kort), uitleg (bij de start), stand, stenen, doel (geslaagd?) en wat er goed ging.
import { newGame, roll } from './engine.js';

function setup(p1, p2) {
  const s = newGame();
  s.reserve = { 1: 15, 2: 15 };
  for (const [pt, n] of Object.entries(p1)) { s.board[+pt] = { owner: 1, count: n }; s.reserve[1] -= n; }
  for (const [pt, n] of Object.entries(p2)) { s.board[+pt] = { owner: 2, count: n }; s.reserve[2] -= n; }
  s.current = 1; s.stage = 'roll';
  return s;
}
// na de les staat wit nog aan zet met een nieuwe worp (dubbel en Tric Trac)
const rerollReady = (s) => s.stage === 'roll' && s.current === 1;

export const LESSONS = [
  {
    title: 'Inbrengen',
    task: 'Breng 2 schijven in met 2 en 4',
    intro: 'Al je 15 schijven beginnen naast het bord, in je bakje. Je hebt 2 en 4 gegooid. Met een 2 komt een schijf op punt 2, met een 4 op punt 4. Tik op het oplichtende punt.',
    done: 'Goed zo! Zo breng je schijven in. Je speelde vanzelf eerst de 2 en daarna de 4: eerst laag, dan hoog.',
    start: () => setup({}, { 24: 2, 19: 5, 17: 3, 13: 5 }),
    dice: [2, 4],
    goal: (s) => s.reserve[1] === 13,
  },
  {
    title: 'Eerst laag, dan hoog',
    task: 'Breng de schijf van punt 8 naar punt 14',
    intro: 'Je gooide 5 en 1. Je speelt altijd eerst de lage steen (1) en dan de hoge (5). Loop met de schijf op punt 8 eerst 1 stap en daarna 5 stappen, naar punt 14.',
    done: 'Precies! 8 + 1 = 9, en 9 + 5 = 14. Het gele cijfertje onderaan liet steeds zien welke steen aan de beurt was.',
    start: () => setup({ 8: 1, 3: 4, 5: 3, 12: 3, 17: 4 }, { 22: 4, 18: 4, 13: 3, 6: 4 }),
    dice: [5, 1],
    goal: (s) => s.board[14].owner === 1 && s.board[8].owner !== 1,
  },
  {
    title: 'Dubbel',
    task: 'Speel 3, 3, 4, 4',
    intro: 'Dubbel 3! Bij een dubbel speel je de steen twee keer en daarna twee keer de onderkant. De onderkant van 3 is 4 (samen altijd 7). Je speelt dus 3, 3, 4, 4. Kies zelf welke schijven.',
    done: 'Heel goed! Na een dubbel mag je opnieuw gooien. Let op: bij de 4e dubbel achter elkaar is je beurt voorbij.',
    start: () => setup({ 2: 3, 4: 3, 6: 3, 9: 3, 11: 3 }, { 22: 5, 20: 5, 15: 5 }),
    dice: [3, 3],
    goal: rerollReady,
  },
  {
    title: 'Tric Trac',
    task: 'Speel 1, 1, 2, 2, 5, 5, 6, 6',
    intro: 'Je gooide 1 en 2: dat is Tric Trac! Je speelt 1, 1, 2, 2, 5, 5, 6, 6, in die volgorde. Daarna mag je opnieuw gooien.',
    done: 'Tric Trac gelukt! Acht zetten in één beurt, en je mag nog eens gooien.',
    start: () => setup({ 2: 3, 4: 3, 6: 3, 9: 3, 11: 3 }, { 22: 5, 20: 5, 15: 5 }),
    dice: [1, 2],
    goal: rerollReady,
  },
  {
    title: 'Slaan',
    task: 'Sla de losse zwarte schijf op punt 10',
    intro: 'Op punt 10 staat één zwarte schijf alleen. Je gooide 3 en 5. Met de 3 kan je schijf van punt 7 daar precies op landen. Dan sla je hem: hij moet naar de bar en helemaal opnieuw beginnen.',
    done: 'Geslagen! De zwarte schijf staat nu op de bar. Zelf zet je je schijven liever met 2 tegelijk: dan kunnen ze niet geslagen worden.',
    start: () => setup({ 7: 1, 3: 4, 5: 4, 12: 3, 1: 3 }, { 10: 1, 22: 4, 18: 5, 14: 5 }),
    dice: [3, 5],
    goal: (s) => s.bar[2] >= 1,
  },
  {
    title: 'Uitspelen',
    task: 'Speel 2 schijven uit met 3 en 6',
    intro: 'Al je schijven staan in je thuisvak (punt 19 tot 24). Daar staan ze vast: ze mogen niet meer lopen, alleen nog uitgespeeld worden. Met een 3 speel je de schijf op punt 22 uit (nog 3 stappen), met een 6 die op punt 19. Tik daarna op je bakje.',
    done: 'Gewonnen gaat zo! Wie als eerste alle 15 schijven uitspeelt, wint het spel. Je kent nu alle regels: veel plezier!',
    start: () => setup({ 19: 3, 20: 3, 21: 3, 22: 2, 23: 2, 24: 2 }, { 5: 5, 3: 5, 1: 5 }),
    dice: [3, 6],
    goal: (s) => s.off[1] >= 2,
  },
];

// Begintoestand van les i: stand plus de vaste worp
export function lessonState(i) {
  const L = LESSONS[i];
  return roll(L.start(), L.dice[0], L.dice[1]);
}
