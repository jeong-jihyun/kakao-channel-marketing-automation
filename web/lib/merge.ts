import type { AppData } from './types.ts';

/** 손대지 않은 예시는 서버에 올리지 않는다. */
export const shouldSave = (d: AppData) => d.touched || d.templates.length > 0 || !d.sample;

/** 두 기기의 기록을 합친다. 같은 메시지는 나중에 고친 쪽, 나머지는 이 기기(b) 쪽을 쓴다. */
export function merge(a: AppData, b: AppData): AppData {
  const union = <T extends { id: string }>(x: T[], y: T[], pick: (p: T, q: T) => T) => {
    const other = new Map(x.map((i) => [i.id, i]));
    const mine = new Set(y.map((i) => i.id));
    return [...y.map((i) => (other.has(i.id) ? pick(other.get(i.id)!, i) : i)), ...x.filter((i) => !mine.has(i.id))];
  };
  const sample = a.sample && b.sample;
  const real = <T extends { sample?: boolean }>(l: T[]) => (sample ? l : l.filter((i) => !i.sample));
  const store = Object.fromEntries(Object.entries(a.store).map(([k, v]) => [k, b.sample && !a.sample ? v : b.store[k as keyof typeof b.store] || v])) as unknown as AppData['store'];
  return {
    sample, touched: true, store,
    messages: real(union(a.messages, b.messages, (p, q) => (p.state === 'sent' && q.state !== 'sent' ? p : q.state === 'sent' && p.state !== 'sent' ? q : Date.parse(p.updatedAt) > Date.parse(q.updatedAt) ? p : q))),
    consents: real(union(a.consents, b.consents, (_, q) => q)),
    templates: union(a.templates, b.templates, (_, q) => q),
  };
}
