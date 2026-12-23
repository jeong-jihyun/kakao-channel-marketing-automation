import { consentStatus, kstDate, sumKnown, addDays } from './core.ts';
import { adWords, blanks } from './writing.ts';
import type { ConsentBatch, Message, Store } from './types.ts';

/**
 * 카카오 화면에서 고를 수 있는 발송 시각: 08:00~20:50, 5분 단위 (한국 손님 기준).
 * 근거(2026-12-23 확인): https://kakaobusiness.gitbook.io/main/ad/moment/messagead/channelmessage/new/send
 * 법(정보통신망법 제50조 제3항)은 21:00~08:00 광고에 별도 동의를 요구하고, 카카오는 그보다 좁게 막는다.
 */
export const OPEN = 8 * 60;
export const CLOSE = 20 * 60 + 50;

export type Status = 'ok' | 'bad' | 'ask' | 'warn'; // ask: 사장님이 확인해야 끝남, warn: 알려만 주고 막지 않음
export type ItemId = 'blank' | 'kind' | 'sender' | 'adflag' | 'consent' | 'time' | 'sameday' | 'adult';
export interface Item { id: ItemId; status: Status; label: string; detail: string }

const minutes = (iso: string) => { const d = new Date(Date.parse(iso) + 9 * 3600_000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const at = (date: string, min: number) => `${date}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00+09:00`;

export type TimeProblem = 'none' | 'past' | 'closed' | 'step' | null;
export function timeProblem(sendAt: string | null, now: Date): TimeProblem {
  if (!sendAt) return 'none';
  if (Date.parse(sendAt) <= now.getTime()) return 'past';
  const m = minutes(sendAt);
  if (m < OPEN || m > CLOSE) return 'closed';
  return m % 5 ? 'step' : null;
}

/** 바로 바꿀 수 있는 가까운 시각. 이미 지난 시각은 권하지 않는다. */
export function suggestTimes(sendAt: string | null, now: Date): string[] {
  const p = timeProblem(sendAt, now);
  if (!p) return [];
  const today = kstDate(now);
  let list: string[];
  if (!sendAt || p === 'past') list = [at(today, 11 * 60), at(addDays(today, 1), 11 * 60), at(addDays(today, 2), 11 * 60)];
  else {
    const day = kstDate(sendAt);
    const m = minutes(sendAt);
    if (p === 'step') list = [at(day, m - (m % 5)), at(day, m - (m % 5) + 5)];
    else if (m < OPEN) list = [at(addDays(day, -1), CLOSE), at(day, OPEN)];
    else list = [at(day, CLOSE), at(addDays(day, 1), OPEN)];
  }
  return list.filter((t) => timeProblem(t, now) === null).slice(0, 2);
}

const ADULT = /주류|맥주|와인|소주|막걸리|위스키|하이볼|전자담배/g;

export function runCheck(m: Message, ctx: { store: Store; consents: ConsentBatch[]; messages: Message[]; now: Date }): Item[] {
  const { store, consents, messages, now } = ctx;
  const text = `${m.title}\n${m.body}`;
  const ad = m.kind === 'ad';
  const items: Item[] = [];
  const add = (id: ItemId, status: Status, label: string, detail: string) => items.push({ id, status, label, detail });

  const left = blanks(text);
  add('blank', left.length ? 'bad' : 'ok', '빈칸 채우기', left.length ? `아직 비어 있어요: ${left.join(' ')}` : '채우지 않은 칸이 없어요');

  if (!ad) {
    const words = adWords(text);
    if (words.length) add('kind', m.check?.notAd ? 'ok' : 'ask', '광고가 섞였는지 보기', `${words.join(', ')} 같은 말이 있어요. 안내에 광고가 섞이면 광고 메시지로 보내야 해요`);
    else add('kind', 'ok', '광고가 섞였는지 보기', '광고로 보이는 말을 찾지 못했어요');
  } else {
    const miss = [!store.sender && '이름', !store.phone && '연락처'].filter(Boolean);
    add('sender', miss.length ? 'bad' : 'ok', '보내는 사람 정보', miss.length ? `${miss.join('과 ')}이 비어 있어요` : `${store.sender}, ${store.phone}. 채널 프로필에도 같은 연락처가 있어야 해요`);
    add('adflag', m.check?.adFlag ? 'ok' : 'ask', '광고 표시와 수신거부', "카카오 화면에서 '광고성 메시지'를 고르면 (광고) 표시와 수신거부 안내가 자동으로 붙어요");
    const today = kstDate(now);
    const not = sumKnown(consents.filter((c) => ['unknown', 'overdue'].includes(consentStatus(c, today))).map((c) => c.count)) ?? 0;
    add('consent', m.check?.consent ? 'ok' : 'ask', '손님 동의', not ? `동의를 확인하지 못한 손님이 ${not.toLocaleString('ko-KR')}명 있어요. 이 손님들은 빼고 보내야 해요` : '광고를 받겠다고 한 손님에게만 보내야 해요');
  }

  const p = timeProblem(m.sendAt, now);
  const why = { none: '아직 정하지 않았어요', past: '이미 지난 시각이에요', step: '카카오 화면에서는 5분 단위로만 고를 수 있어요', closed: '카카오 화면에서는 아침 8시부터 저녁 8시 50분까지만 고를 수 있어요' };
  add('time', p ? 'bad' : 'ok', '보낼 시각', p ? why[p] : '카카오 화면에서 고를 수 있는 시각이에요');

  if (ad && m.sendAt) {
    const same = messages.filter((x) => x.id !== m.id && x.kind === 'ad' && x.sendAt && kstDate(x.sendAt) === kstDate(m.sendAt!));
    if (same.length) add('sameday', 'warn', '같은 날 다른 광고', `${same.map((x) => x.name).join(', ')}도 같은 날이에요. 하루에 여러 번 보내면 채널을 차단하는 손님이 늘 수 있어요`);
  }
  const adult = [...new Set(text.match(ADULT) ?? [])];
  if (adult.length) add('adult', 'warn', '술이나 전자담배', `${adult.join(', ')} 이야기가 있어요. 성인 인증 채널에서만 보낼 수 있으니 채널 설정을 확인해 주세요`);
  return items;
}

export const remaining = (items: Item[]) => items.filter((i) => i.status === 'bad' || i.status === 'ask');

/** 점검 결과를 메시지에 반영한다. 남은 것이 있으면 '준비 됨'이 될 수 없다. */
export function applyCheck(m: Message, items: Item[], finish: boolean): Message {
  const left = remaining(items);
  return { ...m, missing: left.map((i) => i.label), state: left.length === 0 && finish ? 'ready' : 'needs_check' };
}

/** 단가나 보낼 수를 모르면 계산하지 않는다. */
export function cost(unit: number | null, people: number | null): number | null {
  return unit === null || people === null ? null : Math.round(unit * people);
}
export function parseNumber(s: string): number | null {
  const t = s.replace(/[,\s]/g, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
/** 그 달에 보내기로 한(보낸) 메시지들의 예상 비용 합. 보낼 수를 모르는 메시지 개수도 함께 준다. */
export function monthCost(messages: Message[], month: string, unit: number | null): { total: number | null; unknown: number } {
  const list = messages.filter((m) => m.sendAt && kstDate(m.sendAt).startsWith(month));
  const each = list.map((m) => cost(unit, m.result?.delivered ?? m.people ?? null));
  return { total: sumKnown(each), unknown: each.filter((c) => c === null).length };
}
