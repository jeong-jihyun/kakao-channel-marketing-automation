'use client';
// 쿠폰 그림을 720x720으로 그린다. 여기서 그린 한 장을 카톡, 손님 화면, 포스터가 똑같이 쓴다.
import { benefit, type Kind } from './event.ts';

export const SIZE = 720;
// 바탕은 늘 흰색, 글자는 진한 갈색. 고른 색(fill)과 곁들이는 색(point)은 그림의 10% 안팎만 쓴다.
const INK = '#2b2523';
export const COLORS = [
  { name: '자몽', fill: '#ff7565', point: '#ffc93c' },
  { name: '오렌지', fill: '#f58220', point: '#ffc93c' },
  { name: '노랑', fill: '#ffc93c', point: '#ff7565' },
];
export const TEMPLATES = [
  { id: 'stamp', name: '도장판', when: '몇 번 오면 되는지 보여요', color: 0, head: '올 때마다 도장 하나씩', need: true },
  { id: 'plain', name: '깔끔한 기본', when: '어디에나 무난해요', color: 0, head: '오랜만이에요, 또 만나요' },
  { id: 'big', name: '숫자 크게', when: '할인을 먼저 보여 줘요', color: 1, head: '이번 행사 동안만 드려요' },
  { id: 'photo', name: '음식 사진', when: '대표 메뉴를 자랑해요', color: 2, head: '새 메뉴가 나왔어요' },
  { id: 'ticket', name: '종이 쿠폰', when: '받은 느낌이 확실해요', color: 1, head: '계산할 때 보여 주세요' },
  { id: 'bowl', name: '그릇 그림', when: '사진이 없어도 돼요', color: 2, head: '따뜻하게 한 그릇 드세요' },
  { id: 'snow', name: '겨울 행사', when: '연말과 추운 날에', color: 0, head: '따뜻한 연말 보내세요' },
];
export interface ArtInput { tpl: string; color: number; head: string; shop: string; kind: Kind; val: number; gift: string; need: number; photo?: HTMLImageElement | null; logo?: HTMLImageElement | null }
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

/** 나눠 받는 글꼴이라, 그릴 글자를 먼저 불러온다 */
export async function loadFont(text: string) { try { await Promise.all([500, 700, 800].map((w) => document.fonts.load(`${w} 60px "Pretendard Variable"`, text))); } catch { /* 기본 글꼴로 그린다 */ } }

type C = CanvasRenderingContext2D;
function lines(c: C, text: string, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const word of text.split(' ')) {
    if (c.measureText(line ? `${line} ${word}` : word).width <= max) { line = line ? `${line} ${word}` : word; continue; }
    if (line) out.push(line);
    line = '';
    for (const ch of word) { if (c.measureText(line + ch).width > max) { out.push(line); line = ''; } line += ch; }
  }
  return line ? [...out, line] : out;
}
/** 정한 줄 수에 들어갈 때까지 글자를 줄인다. 그린 높이를 돌려준다. base 가 bottom 이면 y 는 아래 끝 */
function text(c: C, s: string, x: number, y: number, o: { size: number; weight: number; max: number; rows?: number; color: string; center?: boolean; bottom?: boolean }): number {
  let size = o.size; let ls: string[];
  for (;;) { c.font = `${o.weight} ${size}px ${FONT}`; c.letterSpacing = `${-size * 0.04}px`; ls = lines(c, s, o.max); if (ls.length <= (o.rows ?? 1) || size < 20) break; size -= 2; }
  const h = size * 1.18; c.fillStyle = o.color; c.textAlign = o.center ? 'center' : 'left'; c.textBaseline = 'middle';
  const top = o.bottom ? y - h * ls.length : y;
  ls.forEach((l, i) => c.fillText(l, x, top + h * (i + 0.5)));
  return h * ls.length;
}
function cover(c: C, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight); const sw = w / k, sh = h / k;
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
function bowl(c: C, x: number, y: number, k: number, color: string, steam: string) {
  c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = color; c.strokeStyle = steam; c.lineCap = 'round'; c.lineWidth = 2.4;
  for (const [px, py] of [[14, 0], [26, -4], [38, 0]]) { c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px - 4, py + 5, px, py + 10); c.quadraticCurveTo(px + 4, py + 15, px, py + 20); c.stroke(); }
  c.beginPath(); c.arc(26, 26, 26, 0, Math.PI); c.fill(); c.beginPath(); c.roundRect(16, 49, 20, 5, 2); c.fill(); c.restore();
}

export function draw(canvas: HTMLCanvasElement, a: ArtInput) {
  const c = canvas.getContext('2d')!; canvas.width = canvas.height = SIZE;
  const p = COLORS[a.color] ?? COLORS[0]; const b = benefit(a); const M = 58; const W = SIZE - M * 2;
  const name = () => {
    let x = M;
    if (a.logo) { c.save(); c.beginPath(); c.arc(x + 40, M + 24, 40, 0, 7); c.clip(); cover(c, a.logo, x, M - 16, 80, 80); c.restore(); x += 98; }
    text(c, a.shop, x, M, { size: 40, weight: 700, max: 470 - x, color: INK });
  };
  const foot = () => { const h = a.head ? text(c, a.head, M, SIZE - M, { size: 38, weight: 500, max: W, color: INK, bottom: true }) + 12 : 0; return h + text(c, b, M, SIZE - M - h, { size: 98, weight: 800, max: W, rows: 2, color: INK, bottom: true }); };
  const dot = (x: number, y: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  c.fillStyle = '#fff'; c.fillRect(0, 0, SIZE, SIZE);
  if (a.tpl === 'stamp') {
    name(); const n = a.need || 10; const cols = Math.min(n <= 10 ? 5 : 7, n); const cell = Math.min(W / cols, n <= 4 ? 150 : 112); const r = cell * 0.39; const top = 136;
    for (let i = 0; i < n; i++) { const x = M + cell * (i % cols + 0.5), y = top + cell * (Math.floor(i / cols) + 0.5); const last = i === n - 1; if (last) dot(x, y, r, p.fill); else { c.strokeStyle = '#d3c7c0'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); } if (i === 0) dot(x, y, r * 0.62, p.point); if (last) text(c, String(n), x, y - r * 0.6, { size: r, weight: 800, max: cell, color: INK, center: true }); }
    foot();
  } else if (a.tpl === 'big') {
    name(); const h = text(c, b, M, 520, { size: 150, weight: 800, max: W, rows: 2, color: INK, bottom: true });
    c.fillStyle = p.fill; c.fillRect(M, 548, W, 26); c.fillStyle = p.point; c.fillRect(M, 520 - h - 34, 96, 14);
    if (a.head) text(c, a.head, M, 606, { size: 44, weight: 700, max: W, color: INK });
  } else if (a.tpl === 'photo') {
    if (a.photo) cover(c, a.photo, 0, 0, SIZE, 400); else { c.fillStyle = '#f5f2f0'; c.fillRect(0, 0, SIZE, 400); bowl(c, 255, 110, 4, p.fill, p.point); }
    c.fillStyle = p.fill; c.fillRect(0, 400, SIZE, 14);
    const h = text(c, b, M, 440, { size: 88, weight: 800, max: W, color: INK });
    if (a.head) text(c, a.head, M, 440 + h + 6, { size: 40, weight: 500, max: W, color: INK });
    text(c, a.shop, M, SIZE - 40, { size: 34, weight: 700, max: W, color: INK, bottom: true });
  } else if (a.tpl === 'ticket') {
    const back = '#f5f2f0'; c.fillStyle = back; c.fillRect(0, 0, SIZE, SIZE);
    c.save(); c.beginPath(); c.roundRect(52, 110, 616, 500, 32); c.clip(); c.fillStyle = '#fff'; c.fillRect(52, 110, 616, 500); c.fillStyle = p.fill; c.fillRect(52, 110, 616, 36); c.restore();
    for (const x of [52, 668]) for (const y of [256, 484]) dot(x, y, 20, back);
    c.strokeStyle = p.fill; c.lineWidth = 4; c.setLineDash([12, 10]); for (const y of [256, 484]) { c.beginPath(); c.moveTo(92, y); c.lineTo(628, y); c.stroke(); } c.setLineDash([]);
    text(c, a.shop, 360, 178, { size: 42, weight: 700, max: 500, color: INK, center: true });
    c.font = `800 92px ${FONT}`; const two = lines(c, b, 520).length > 1;
    text(c, b, 360, two ? 270 : 316, { size: 92, weight: 800, max: 520, rows: 2, color: INK, center: true });
    if (a.head) text(c, a.head, 360, 522, { size: 36, weight: 500, max: 520, color: INK, center: true });
  } else if (a.tpl === 'bowl') {
    bowl(c, 410, 100, 4.8, p.fill, p.point); name(); foot();
  } else if (a.tpl === 'snow') {
    c.fillStyle = p.fill; c.beginPath(); c.moveTo(590, 96); c.lineTo(660, 210); c.lineTo(626, 210); c.lineTo(682, 326); c.lineTo(498, 326); c.lineTo(554, 210); c.lineTo(520, 210); c.closePath(); c.fill(); c.fillRect(574, 326, 32, 40);
    for (const [x, y, r] of [[96, 216, 11], [212, 172, 8], [327, 245, 13], [446, 170, 9], [154, 330, 9], [270, 352, 8], [413, 330, 10]]) dot(x, y, r, p.point);
    name(); foot();
  } else {
    c.fillStyle = p.fill; c.beginPath(); c.moveTo(SIZE, 0); c.arc(SIZE, 0, 230, Math.PI / 2, Math.PI); c.closePath(); c.fill(); dot(470, 214, 22, p.point);
    name(); const h = foot(); c.fillStyle = p.fill; c.fillRect(M, SIZE - M - h - 34, 72, 14);
  }
}
/** 받은 시안은 자르지 않고 흰 바탕 정사각형에 맞춰 넣는다 */
export function drawUpload(canvas: HTMLCanvasElement, img: HTMLImageElement) {
  const c = canvas.getContext('2d')!; canvas.width = canvas.height = SIZE; c.fillStyle = '#fff'; c.fillRect(0, 0, SIZE, SIZE);
  const k = Math.min(SIZE / img.naturalWidth, SIZE / img.naturalHeight); const w = img.naturalWidth * k, h = img.naturalHeight * k; c.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
}
export function toJpeg(canvas: HTMLCanvasElement): string {
  for (const q of [0.88, 0.75, 0.6, 0.45]) { const s = canvas.toDataURL('image/jpeg', q).split(',')[1]; if (s.length < 520_000) return s; }
  throw new Error('BIG');
}
export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((ok, no) => { const url = URL.createObjectURL(file); const i = new Image(); i.onload = () => ok(i); i.onerror = () => { URL.revokeObjectURL(url); no(new Error('IMAGE')); }; i.src = url; });
}
