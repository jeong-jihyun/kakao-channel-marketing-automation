import type { ConsentBatch, Message } from './types.ts';

const KST = 9 * 3600_000;
const DAY = 86400_000;

/** 어떤 시각이든 한국 날짜(YYYY-MM-DD)로 바꾼다. */
export function kstDate(at: Date | string): string {
  return new Date(new Date(at).getTime() + KST).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY);
}

export type ConsentStatus = 'ok' | 'due' | 'overdue' | 'unknown';

/** 동의(또는 마지막 확인)한 날부터 2년. 2025-01-10 이면 2027-01-09 까지. */
export function consentDeadline(b: Pick<ConsentBatch, 'consentedAt' | 'confirmedAt'>): string | null {
  const base = b.confirmedAt ?? b.consentedAt;
  if (!base) return null;
  const [y, m, d] = base.split('-').map(Number);
  // 2월 29일 동의는 평년의 3월 1일로 넘어가므로 하루를 빼면 2월 28일이 된다.
  return new Date(Date.UTC(y + 2, m - 1, d) - DAY).toISOString().slice(0, 10);
}

export function consentStatus(b: Pick<ConsentBatch, 'consentedAt' | 'confirmedAt'>, today: string, warnDays = 30): ConsentStatus {
  const end = consentDeadline(b);
  if (!end) return 'unknown';
  const left = daysBetween(today, end);
  if (left < 0) return 'overdue';
  return left <= warnDays ? 'due' : 'ok';
}

/** 모르는 값은 0 이 아니라 null 로 둔다. */
export function sumKnown(values: (number | null | undefined)[]): number | null {
  const known = values.filter((v): v is number => typeof v === 'number');
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

export function couponRate(coupons: number | null, delivered: number | null): number | null {
  if (coupons === null || delivered === null || delivered <= 0) return null;
  return coupons / delivered;
}

export interface Summary { count: number; delivered: number | null; coupons: number | null; sales: number | null; rate: number | null }

/** days 가 null 이면 전체 기간. 사용률은 보낸 수와 쿠폰 수를 둘 다 아는 메시지로만 계산한다. */
export function sentWithin(messages: Message[], today: string, days: number | null): Message[] {
  return messages
    .filter((m) => m.state === 'sent' && m.sendAt)
    .filter((m) => days === null || daysBetween(kstDate(m.sendAt!), today) < days)
    .sort((a, b) => b.sendAt!.localeCompare(a.sendAt!));
}

export function summarize(sent: Message[]): Summary {
  const r = sent.map((m) => m.result);
  const both = r.filter((x) => x && x.delivered !== null && x.coupons !== null);
  return {
    count: sent.length,
    delivered: sumKnown(r.map((x) => x?.delivered)),
    coupons: sumKnown(r.map((x) => x?.coupons)),
    sales: sumKnown(r.map((x) => x?.sales)),
    rate: couponRate(sumKnown(both.map((x) => x!.coupons)), sumKnown(both.map((x) => x!.delivered))),
  };
}

/** 다음에 보낼 메시지: 아직 안 보냈고 날짜가 가장 가까운 것. */
export function nextMessage(messages: Message[], now: Date): Message | null {
  return messages
    .filter((m) => m.state !== 'sent' && m.sendAt && new Date(m.sendAt) >= now)
    .sort((a, b) => Date.parse(a.sendAt!) - Date.parse(b.sendAt!))[0] ?? null;
}
