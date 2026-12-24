'use client';
import { useCallback, useEffect, useState } from 'react';
import type { EventData } from './event.ts';

export type Answer<T = Record<string, unknown>> = { ok: true; data: T } | { ok: false; code: string; message: string };
export async function post<T = Record<string, unknown>>(url: string, body: object): Promise<Answer<T>> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: d as T } : { ok: false, code: d.error?.code ?? 'SERVER', message: d.error?.message ?? '서버가 답하지 못했어요. 다시 해 주세요' };
  } catch { return { ok: false, code: 'OFFLINE', message: '인터넷 연결을 확인하고 다시 해 주세요' }; }
}
export interface EventList { clients: { name: string; till: string }[]; events: EventData[] }
type State<T> = { data: T | null; error: string; reload: () => Promise<void> };

/** 화면으로 돌아오거나 곧 나갈 예약이 있으면 다시 읽는다 */
function useLoad<T>(url: string | null, soon: (d: T) => boolean): State<T> {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!url) return;
    try {
      const res = await fetch(url, { cache: 'no-store' }); const d = await res.json();
      if (res.ok) { setData(d); setError(''); } else setError(d.error?.message ?? '불러오지 못했어요');
    } catch { setError('인터넷 연결을 확인해 주세요'); }
  }, [url]);
  useEffect(() => {
    void reload();
    const wake = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', wake); return () => document.removeEventListener('visibilitychange', wake);
  }, [reload]);
  // 예약 시각은 화면을 켜 둔 사이에 다가온다. 그래서 5초마다 지금 시각으로 다시 따진다
  useEffect(() => { if (!data) return; const t = setInterval(() => { if (document.visibilityState === 'visible' && soon(data)) void reload(); }, 5000); return () => clearInterval(t); }, [data, soon, reload]);
  return { data, error, reload };
}
const moving = (e: EventData) => e.sendStatus === 'sending' || (e.sendStatus === 'scheduled' && Date.parse(e.sendAt!) - Date.now() < 120_000);
const anyMoving = (d: EventList) => d.events.some(moving);
export const useEvents = () => useLoad<EventList>('/api/event', anyMoving);
export const useEvent = (id: string | null) => useLoad<EventData>(id && `/api/event?id=${id}`, moving);

export async function copy(text: string): Promise<boolean> { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
