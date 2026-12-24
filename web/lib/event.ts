// 쿠폰 행사의 모양과 계산. 화면과 서버가 함께 쓰고, 마지막 판단은 DB(db/6_events.sql)가 한다.
import { num } from './format.ts';

export type Kind = 'won' | 'pct' | 'gift';
export type Fee = 'event' | 'each';
export interface Order { shop: string; kind: Kind; val: number; gift: string; cap: number; min: number; qty: number; from: string; to: string; need: number }
export interface Design { mode: 'tpl' | 'up'; tpl: string; color: number }
export interface Counts { listed: number; sent: number; failed: number; unknown: number; opened: number; taken: number; used: number; sales: number; off: number; left: number; stamps: number; started: number; full: number }
export interface EventData extends Order {
  id: string; code: string; rev: number; head: string; design: Design | null; art: boolean; fee: Fee; feeAmount: number;
  approvedAt: string | null; approvedBy: 'app' | 'owner' | null; paidAt: string | null; mode: 'test' | 'real' | null; sendAt: string | null;
  sendStatus: 'scheduled' | 'sending' | 'done' | 'failed' | null; sendError: string | null; demo: boolean; createdAt: string;
  n: Counts; by: { src: string; taken: number; used: number }[]; opens: Record<string, number>; ownerKey?: string; till?: string | null;
}
export const SITE = 'https://dangoltalk.vercel.app';
export const PRICE = { event: 50_000, each: 50 };
export const feeOf = (fee: Fee, qty: number) => (fee === 'event' ? PRICE.event : qty * PRICE.each);
export const benefit = (o: Pick<Order, 'kind' | 'val' | 'gift'>) => (o.kind === 'won' ? `${num(o.val)}원 할인` : o.kind === 'pct' ? `${o.val}% 할인` : `${o.gift} 무료`);
/** 적립식이면 몇 번 오면 되는지까지 */
export const title = (o: Pick<Order, 'kind' | 'val' | 'gift' | 'need'>) => `${o.need ? `${o.need}번 오면 ` : ''}${benefit(o)}`;
export const offOf = (o: Pick<Order, 'kind' | 'val' | 'cap'>, pay: number) => (o.kind === 'won' ? Math.min(o.val, pay) : o.kind === 'pct' ? Math.min(Math.floor((pay * o.val) / 100), o.cap) : 0);
export const cond = (o: { min: number; cap?: number | null; kind?: Kind; need?: number }) => [o.need ? `${o.min ? `${num(o.min)}원 이상 살 때마다` : '한 번 올 때'} 도장 1개` : o.min ? `${num(o.min)}원 이상 살 때` : '얼마를 사도', o.cap && o.kind !== 'won' && o.kind !== 'gift' ? `최대 ${num(o.cap)}원` : ''].filter(Boolean).join(', ');
export const days = (o: { from: string; to: string }) => `${o.from.replaceAll('-', '.')} ~ ${o.to.replaceAll('-', '.')}`;
export const SRC: Record<string, string> = { list: '명단 발송', talk: '카톡 링크', text: '문자 링크', poster: '매장 포스터', link: '그 밖의 링크' };

/** 틀린 칸과 고칠 말. 없으면 null */
export function orderProblem(o: Order, today: string): { at: keyof Order; text: string } | null {
  const whole = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  if (!o.shop.trim() || o.shop.trim().length > 20) return { at: 'shop', text: '가게 이름을 20자까지 적어 주세요' };
  if (o.kind === 'won' && !whole(o.val, 1, 1_000_000)) return { at: 'val', text: '할인 금액을 1원부터 100만 원까지 적어 주세요' };
  if (o.kind === 'pct' && !whole(o.val, 1, 100)) return { at: 'val', text: '1부터 100까지 적어 주세요' };
  if (o.kind === 'pct' && !whole(o.cap, 1, 10_000_000)) return { at: 'cap', text: '한 번에 최대 얼마까지 깎아 줄지 적어 주세요' };
  if (o.kind === 'gift' && (!o.gift.trim() || o.gift.trim().length > 12)) return { at: 'gift', text: '드릴 것을 12자까지 적어 주세요. 예: 음료 1잔' };
  if (!whole(o.min, 0, 100_000_000)) return { at: 'min', text: '숫자로 적어 주세요. 조건이 없으면 0이에요' };
  if (o.need !== 0 && !whole(o.need, 2, 20)) return { at: 'need', text: '2번부터 20번까지 정할 수 있어요' };
  if (!o.need && o.kind === 'won' && o.min > 0 && o.val > o.min) return { at: 'min', text: '할인보다 적은 금액이에요. 더 크게 적어 주세요' };
  if (!whole(o.qty, 1, 10_000)) return { at: 'qty', text: '1장부터 10,000장까지 만들 수 있어요' };
  if (!/^\d{4}-\d\d-\d\d$/.test(o.from)) return { at: 'from', text: '시작하는 날을 골라 주세요' };
  if (!/^\d{4}-\d\d-\d\d$/.test(o.to)) return { at: 'to', text: '끝나는 날을 골라 주세요' };
  if (o.to < o.from) return { at: 'to', text: '시작하는 날보다 빨라요' };
  if (o.to < today) return { at: 'to', text: '이미 지난 날이에요' };
  return null;
}

/** 엑셀에서 앞의 0이 빠진 번호, +82 번호, 줄표가 든 번호를 모두 01012345678 꼴로 */
export function phoneOf(cell: string): string | null {
  let d = cell.replace(/\D/g, '');
  if (d.startsWith('82') && d.length >= 11) d = `0${d.slice(2).replace(/^0/, '')}`;
  if (/^1[016789]\d{7,8}$/.test(d)) d = `0${d}`;
  return /^01[016789]\d{7,8}$/.test(d) ? d : null;
}
/** 줄마다 번호 하나. 번호가 없는 제목 줄과 빈 줄은 건너뛰고, 숫자는 있는데 번호가 아니면 '틀린 번호'로 센다 */
export function phonesIn(rows: string[][]): string[] {
  const out: string[] = [];
  for (const row of rows) {
    const hit = row.map(phoneOf).find(Boolean);
    if (hit) out.push(hit);
    else { const odd = row.find((c) => c.replace(/\D/g, '').length >= 7 && /^[\d\s+().-]+$/.test(c.trim()) && !/^\d{4}[-.]\d\d?[-.]\d\d?$/.test(c.trim())); if (odd) out.push(odd.replace(/\D/g, '').slice(0, 20)); }
  }
  return out;
}
export const FAKE_PHONES = [1, 2, 3, 4, 5, 6, 7, 1, 9, 10, 11, 12, 13, 14, 15].map((n) => `010-0000-${1000 + n}`).concat('010-0000-10');
