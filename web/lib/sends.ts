'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { markSent } from './store.ts';
import type { Message } from './types.ts';

export type SendStatus = 'scheduled' | 'sending' | 'sent' | 'failed' | 'unknown' | 'cancelled';
/** test: 앱 안에서만, me: 내 카카오톡으로, real: 채널 친구에게 */
export type Mode = 'test' | 'me' | 'real';
export interface Send { id: string; message_id: string; mode: Mode; title: string; send_at: string; status: SendStatus; error: string | null; finished_at: string | null; created_at: string; code: string; coupon: string | null; taken: number; used: number; sales: number }
export interface SendData { connected: string | null; login: boolean; kakao: boolean; kakaoReady: boolean; sends: Send[]; ready: boolean }

const START: SendData = { connected: null, login: false, kakao: false, kakaoReady: false, sends: [], ready: false };
let data = START;
const listeners = new Set<() => void>();
const set = (d: SendData) => { data = d; listeners.forEach((l) => l()); };

export async function refreshSends(): Promise<void> {
  try {
    const res = await fetch('/api/sends', { cache: 'no-store' });
    if (!res.ok) return;
    const d = await res.json();
    set({ ...d, ready: true });
    for (const s of d.sends as Send[]) if (s.mode === 'real' && s.status === 'sent') markSent(s.message_id, s.send_at);
  } catch { /* 인터넷이 끊겼으면 다음에 다시 */ }
}

let users = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const active = (s: Send) => s.status === 'scheduled' || s.status === 'sending';
const soon = (s: Send) => s.status === 'sending' || (s.status === 'scheduled' && Date.parse(s.send_at) - Date.now() < 120_000);
const tick = () => { if (document.visibilityState === 'visible' && data.sends.some(soon)) void refreshSends(); };
const wake = () => { if (document.visibilityState === 'visible') void refreshSends(); };

/** 곧 나갈 예약이 있을 때만 5초마다 확인한다. */
export function useSends(): SendData {
  useEffect(() => {
    if (users++ === 0) { void refreshSends(); timer = setInterval(tick, 5000); document.addEventListener('visibilitychange', wake); }
    return () => { if (--users === 0) { clearInterval(timer); document.removeEventListener('visibilitychange', wake); } };
  }, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => data, () => START);
}

export const activeSend = (d: SendData, id: string) => d.sends.find((s) => s.message_id === id && active(s)) ?? null;
export const lastSend = (d: SendData, id: string) => d.sends.find((s) => s.message_id === id && s.status !== 'cancelled') ?? null;

async function ask(url: string, init: RequestInit): Promise<string | null> {
  try {
    const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
    const d = await res.json().catch(() => ({}));
    await refreshSends();
    return res.ok ? null : d.error?.message ?? '서버가 답하지 못했어요';
  } catch { return '인터넷 연결을 확인하고 다시 해 주세요'; }
}
/** 모두 성공하면 null, 아니면 보여 줄 말을 돌려준다. */
export const schedule = (m: Message, mode: Mode, sendAt: string | null, shopName: string) =>
  ask('/api/sends', { method: 'POST', body: JSON.stringify({ messageId: m.id, title: m.title, body: m.body, kind: m.kind, mode, sendAt, shopName, coupon: m.coupon ?? null, couponDays: m.couponDays ?? 14 }) });
export const fillTrial = (shopName: string) => ask('/api/fill', { method: 'POST', body: JSON.stringify({ shopName }) });
export const useCoupon = (number: string, amount: number) => ask('/api/coupon', { method: 'POST', body: JSON.stringify({ number, amount }) });
export const undoCoupon = (number: string) => ask(`/api/coupon?number=${number}`, { method: 'DELETE' });
/** 메시지에 쿠폰을 넣은 뒤에는, 쿠폰 없이 했던 예전 시험을 이어 가지 않는다. */
export const doneSend = (d: SendData, m: Message) => d.sends.find((s) => s.message_id === m.id && s.status === 'sent' && (s.mode === 'real' || !m.coupon || !!s.coupon)) ?? null;

/** 가게에서 처리한 쿠폰을 성과에 더한다. 사장님이 직접 적은 값이 있으면 그 값이 먼저다. */
export function withCoupons(messages: Message[], sends: Send[]): Message[] {
  return messages.map((m) => {
    const s = m.state === 'sent' ? sends.find((x) => x.message_id === m.id && x.mode === 'real' && x.status === 'sent' && x.coupon) : null;
    if (!s) return m;
    const r = m.result;
    const typed = r?.coupons != null || r?.sales != null;
    return { ...m, result: { delivered: r?.delivered ?? null, coupons: r?.coupons ?? s.used, sales: r?.sales ?? s.sales, source: typed ? r!.source : '가게에서 처리한 쿠폰 번호' } };
  });
}
export const cancelSend = (id: string) => ask(`/api/sends?id=${id}`, { method: 'DELETE' });
export const connect = (keys: { accessKey: string; secretKey: string; senderKey: string }) => ask('/api/connection', { method: 'PUT', body: JSON.stringify(keys) });
export const kakaoOff = () => ask('/api/kakao', { method: 'DELETE' });
export const disconnect = () => ask('/api/connection', { method: 'DELETE' });
