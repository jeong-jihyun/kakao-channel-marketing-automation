'use client';
// 로그인한 가게의 기록을 서버와 맞춘다. 기기 저장(localStorage)이 먼저이고, 인터넷이 끊겨도 계속 쓸 수 있다.
import { merge, shouldSave } from './merge.ts';
import { onCommit, peek, replaceData, resetData } from './store.ts';
import type { AppData } from './types.ts';

const KEY = 'dangoltalk.sync';
interface Sync { acct: string; rev: number; dirty: boolean }
const get = (): Sync | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const put = (s: Sync | null) => { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* 저장 못 해도 화면은 쓸 수 있다 */ } };

let running: Promise<boolean> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

async function once(): Promise<boolean> {
  const res = await fetch('/api/data', { cache: 'no-store' });
  if (!res.ok) return false;
  const server = (await res.json()) as { acct: string; rev: number; data: AppData | null } | null;
  if (!server) return true; // 로그인하지 않았으면 이 기기에만 둔다
  let mine = get();
  // 다른 계정으로 바꿔 로그인했으면 이전 사람의 기록을 섞지 않는다
  if (mine && mine.acct !== server.acct) { resetData(); mine = null; }
  const local = peek();
  if (!mine) {
    const both = server.data ? (shouldSave(local) ? merge(server.data, local) : server.data) : null;
    if (both) replaceData(both);
    put({ acct: server.acct, rev: server.rev, dirty: shouldSave(local) });
  } else if (server.rev !== mine.rev) {
    if (server.data) replaceData(mine.dirty ? merge(server.data, local) : server.data);
    put({ ...mine, rev: server.rev });
  }
  const now = get();
  if (!now?.dirty) return true;
  put({ ...now, dirty: false });
  const saved = await fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rev: now.rev, data: peek() }) }).catch(() => null);
  if (saved?.ok) { const { rev } = await saved.json(); put({ ...get()!, rev }); return !get()!.dirty; }
  put({ ...get()!, dirty: true });
  return false;
}

/** 서버와 맞춘다. 다른 기기가 먼저 저장했으면 합쳐서 다시 저장한다. */
export function sync(): Promise<boolean> {
  running ??= (async () => { for (let i = 0; i < 3; i++) { try { if (await once()) return true; } catch { return false; } } return false; })().finally(() => { running = null; });
  return running;
}
const later = () => { clearTimeout(timer); timer = setTimeout(async () => { if (running) await running; if (get()?.dirty) void sync(); }, 700); };

/** 화면이 켜져 있는 동안 한 번만 건다. */
export function startSync(): () => void {
  const off = onCommit(() => { const s = get(); if (!s) return; put({ ...s, dirty: true }); later(); });
  const wake = () => { if (document.visibilityState === 'visible') void sync(); };
  void sync();
  document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
  return () => { off(); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
}

/** 저장을 마친 뒤 나가고, 이 기기에서 내 기록을 지운다. 저장하지 못했으면 나가지 않는다. */
export async function logout(): Promise<string | null> {
  if (running) await running;
  if (!(await sync())) return '아직 저장하지 못한 기록이 있어요. 인터넷을 확인하고 다시 해 주세요';
  const res = await fetch('/api/login', { method: 'DELETE' }).catch(() => null);
  if (!res?.ok) return '로그아웃하지 못했어요. 다시 해 주세요';
  put(null); resetData();
  return null;
}
