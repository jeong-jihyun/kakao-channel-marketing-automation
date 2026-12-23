import { daysBetween, kstDate } from './core.ts';

const TZ = 'Asia/Seoul';
export const num = (n: number) => n.toLocaleString('ko-KR');
export const won = (n: number | null) => (n === null ? '데이터 없음' : `${num(n)}원`);
export const count = (n: number | null, unit: string) => (n === null ? '데이터 없음' : `${num(n)}${unit}`);
export const percent = (r: number | null) => (r === null ? '데이터 없음' : `${(r * 100).toFixed(1)}%`);

export function dayLabel(at: string): string {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(at));
}
export function timeLabel(at: string): string {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));
}
export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
export function untilLabel(at: string, today: string): string {
  const d = daysBetween(today, kstDate(at));
  if (d === 0) return '오늘';
  if (d === 1) return '내일';
  return d > 0 ? `${d}일 뒤` : `${-d}일 전`;
}
