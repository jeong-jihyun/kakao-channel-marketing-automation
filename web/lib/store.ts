'use client';
import { useSyncExternalStore } from 'react';
import { kstDate } from './core.ts';
import { emptyStore, makeSample, sampleStore } from './sample.ts';
import type { AppData, Store } from './types.ts';

const KEY = 'dangoltalk.v1';
let data: AppData | null = null;
const listeners = new Set<() => void>();

function initial(): AppData {
  const today = kstDate(new Date());
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<AppData>;
      const store = { ...emptyStore, ...saved.store };
      // 예시 상태에서는 가게 정보만 저장하고, 예시 메시지는 오늘 날짜로 다시 만든다.
      if (saved.sample) return { sample: true, store, ...makeSample(today) };
      return { sample: false, store, messages: saved.messages ?? [], consents: saved.consents ?? [] };
    }
  } catch { /* 저장소를 못 쓰거나 값이 깨졌으면 예시로 시작 */ }
  return { sample: true, store: sampleStore, ...makeSample(today) };
}

const read = () => (data ??= initial());

/** 저장에 성공하면 true. 사생활 보호 모드 등에서는 false. */
function commit(next: AppData): boolean {
  data = next;
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify(next.sample ? { sample: true, store: next.store } : next));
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
export const clearSample = () => commit({ sample: false, store: read().store.name === sampleStore.name ? { ...read().store, name: '' } : read().store, messages: [], consents: [] });
export const restoreSample = () => {
  const s = read().store;
  return commit({ sample: true, store: { ...s, name: s.name || sampleStore.name }, ...makeSample(kstDate(new Date())) });
};
