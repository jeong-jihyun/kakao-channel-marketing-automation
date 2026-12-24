'use client';
import { useSyncExternalStore } from 'react';
import { kstDate } from './core.ts';
import { makeMany, MANY } from './many.ts';
import { emptyStore, makeSample, sampleStore } from './sample.ts';
import type { AppData, ConsentBatch, Message, Store, Template } from './types.ts';

const KEY = 'dangoltalk.v1';
const WRITING = 'dangoltalk.writing';
let data: AppData | null = null;
const listeners = new Set<() => void>();

function initial(): AppData {
  const today = kstDate(new Date());
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<AppData>;
      const store = { ...emptyStore, ...saved.store };
      // 손대지 않은 예시는 오늘 날짜로 다시 만든다.
      const templates = saved.templates ?? [];
      if (saved.sample && !saved.touched) return { sample: true, touched: false, store, templates, ...makeSample(today) };
      return { sample: !!saved.sample, touched: true, store, templates, messages: saved.messages ?? [], consents: saved.consents ?? [] };
    }
  } catch { /* 저장소를 못 쓰거나 값이 깨졌으면 예시로 시작 */ }
  return { sample: true, touched: false, store: sampleStore, templates: [], ...makeSample(today) };
}

const saved = new Set<() => void>();
/** 사용자가 바꿨을 때만 부른다. 서버에서 받아 온 것은 부르지 않는다. */
export const onCommit = (f: () => void) => { saved.add(f); return () => { saved.delete(f); }; };

const read = () => (data ??= initial());

export const peek = () => read();
/** 서버에서 받은 기록으로 바꾼다. */
export const replaceData = (d: AppData) => write({ ...d, store: { ...emptyStore, ...d.store } });
/** 이 기기의 기록을 지우고 예시로 돌아간다. */
export function resetData() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(WRITING); } catch { /* 지울 것이 없다 */ }
  data = null; listeners.forEach((l) => l());
}

function commit(next: AppData): boolean {
  const ok = write(next);
  saved.forEach((f) => f());
  return ok;
}
/** 저장에 성공하면 true. 사생활 보호 모드 등에서는 false. */
function write(next: AppData): boolean {
  data = next;
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    return true;
  } catch { return false; }
}

const subscribe = (l: () => void) => {
  const other = (e: StorageEvent) => { if (e.key === KEY) { data = null; l(); } };
  listeners.add(l);
  window.addEventListener('storage', other);
  return () => { listeners.delete(l); window.removeEventListener('storage', other); };
};

/** 서버에서 그릴 때와 첫 화면에서는 null 이다. */
export const useAppData = () => useSyncExternalStore<AppData | null>(subscribe, read, () => null);

export const saveStore = (store: Store) => commit({ ...read(), store });

/** 새 메시지는 맨 앞에, 이미 있는 메시지는 제자리에 저장한다. */
export function saveMessage(m: Message): boolean {
  const d = read();
  const { sample: _, ...mine } = m;
  const at = d.messages.findIndex((x) => x.id === m.id);
  const messages = at < 0 ? [mine, ...d.messages] : d.messages.map((x, i) => (i === at ? mine : x));
  return commit({ ...d, touched: true, messages });
}

/** 실제로 나간(또는 직접 보낸) 메시지로 표시한다. 이미 표시했으면 그대로 둔다. */
export function markSent(id: string, at: string) {
  const m = read().messages.find((x) => x.id === id);
  if (!m || m.state === 'sent') return;
  saveMessage({ ...m, state: 'sent', sendAt: at, missing: [], result: { delivered: null, coupons: null, sales: null, source: '아직 적지 않음' } });
}

/** 지우고, 되돌리는 함수를 돌려준다. */
export function removeMessage(id: string): () => void {
  const at = read().messages.findIndex((m) => m.id === id);
  const gone = read().messages[at];
  commit({ ...read(), touched: true, messages: read().messages.filter((m) => m.id !== id) });
  return () => {
    if (!gone || read().messages.some((m) => m.id === id)) return;
    commit({ ...read(), messages: read().messages.toSpliced(at, 0, gone) });
  };
}

export function saveConsent(c: ConsentBatch): boolean {
  const d = read();
  const { sample: _, ...mine } = c;
  const has = d.consents.some((x) => x.id === c.id);
  return commit({ ...d, touched: true, consents: has ? d.consents.map((x) => (x.id === c.id ? mine : x)) : [mine, ...d.consents] });
}
export function removeConsent(id: string): () => void {
  const at = read().consents.findIndex((c) => c.id === id);
  const gone = read().consents[at];
  commit({ ...read(), touched: true, consents: read().consents.filter((c) => c.id !== id) });
  return () => { if (gone && !read().consents.some((c) => c.id === id)) commit({ ...read(), consents: read().consents.toSpliced(at, 0, gone) }); };
}

export const saveTemplate = (t: Template) => commit({ ...read(), templates: [t, ...read().templates] });
export function removeTemplate(id: string): () => void {
  const gone = read().templates.find((t) => t.id === id);
  commit({ ...read(), templates: read().templates.filter((t) => t.id !== id) });
  return () => { if (gone) commit({ ...read(), templates: [gone, ...read().templates.filter((t) => t.id !== id)] }); };
}

/** 예시만 지운다. 직접 쓰거나 고친 것은 남긴다. */
export function clearSample(): boolean {
  const d = read();
  const store = Object.fromEntries(Object.entries(d.store).map(([k, v]) => [k, v === sampleStore[k as keyof Store] ? '' : v])) as unknown as Store;
  return commit({ ...d, sample: false, touched: true, store, messages: d.messages.filter((m) => !m.sample), consents: d.consents.filter((c) => !c.sample), templates: d.templates.filter((t) => !t.id.startsWith(MANY)) });
}
/** 앱을 이해하기 쉽게 1년치 시험 데이터를 채운다. 내 기록은 그대로 두고 뒤에 붙인다. */
export function fillMany(): boolean {
  const d = read();
  const today = kstDate(new Date());
  const s = makeSample(today); const x = makeMany(today);
  const add = <T extends { id: string }>(mine: T[], more: T[]) => [...mine, ...more.filter((m) => !mine.some((i) => i.id === m.id))];
  return commit({
    sample: true, touched: true, store: Object.values(d.store).some(Boolean) ? d.store : sampleStore,
    messages: add(d.messages, [...s.messages, ...x.messages]), consents: add(d.consents, [...s.consents, ...x.consents]), templates: add(d.templates, x.templates),
  });
}
/** 내 기록은 그대로 두고 예시를 뒤에 붙인다. */
export function restoreSample(): boolean {
  const d = read();
  const s = makeSample(kstDate(new Date()));
  const has = (list: { id: string }[], id: string) => list.some((x) => x.id === id);
  return commit({
    ...d, sample: true, touched: d.messages.length + d.consents.length > 0,
    store: Object.values(d.store).some(Boolean) ? d.store : sampleStore,
    messages: [...d.messages, ...s.messages.filter((m) => !has(d.messages, m.id))],
    consents: [...d.consents, ...s.consents.filter((c) => !has(d.consents, c.id))],
  });
}

/** 쓰다 만 글. 화면을 나가도 남겨 두었다가 다시 불러온다. */
export function loadWriting<T>(key: string): T | null {
  try { const w = JSON.parse(localStorage.getItem(WRITING) ?? 'null'); return w?.key === key ? w.form : null; } catch { return null; }
}
export function keepWriting(key: string, form: unknown | null) {
  try { if (form) localStorage.setItem(WRITING, JSON.stringify({ key, form })); else localStorage.removeItem(WRITING); } catch { /* 저장 못 해도 계속 쓸 수 있다 */ }
}
