'use client';
import { useEffect, useState } from 'react';
import { dateLabel, dayLabel, timeLabel } from '@/lib/format';

export interface GuestPage { mode: 'test' | 'me' | 'real'; kind: 'ad' | 'info'; title: string; body: string; shop: string; coupon: string | null; until: string }
interface Taken { number: string; usedAt: string | null }

/** 손님이 카카오톡에서 눌러 보는 화면. 받은 쿠폰은 이 휴대폰에서 다시 열어도 그대로 보인다. */
export function Guest({ code, page }: { code: string; page: GuestPage }) {
  const key = `dangoltalk.c.${code}`;
  const [taken, setTaken] = useState<Taken | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const take = async (holder: string) => {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/take', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, holder }) });
      const d = await res.json();
      if (res.ok) setTaken(d); else setError(d.error?.message ?? '쿠폰을 받지 못했어요');
    } catch { setError('인터넷 연결을 확인하고 다시 눌러 주세요'); }
    setBusy(false);
  };
  const kept = () => { try { return localStorage.getItem(key); } catch { return null; } };
  const press = () => {
    const holder = kept() ?? crypto.randomUUID();
    try { localStorage.setItem(key, holder); } catch { /* 저장 못 해도 번호는 보인다 */ }
    void take(holder);
  };
  useEffect(() => {
    const again = () => { const h = kept(); if (h && document.visibilityState === 'visible') void take(h); };
    again();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return (
    <>
      {page.mode !== 'real' && <p className="note warn">시험으로 보낸 메시지예요. 실제 쿠폰이 아니에요.</p>}
      <p className="note">{page.kind === 'ad' && '(광고) '}{page.shop}</p>
      <h1>{page.title}</h1>
      <p className="guest-body">{page.body}</p>
      {page.coupon && (
        <section className="box ticket" aria-live="polite">
          <h2>{page.coupon}</h2>
          <p>{dateLabel(page.until)}까지 쓸 수 있어요</p>
          {taken?.usedAt ? <p className="number"><b>사용한 쿠폰</b><small>{dayLabel(taken.usedAt)} {timeLabel(taken.usedAt)}</small></p>
            : taken ? <p className="number"><small>쿠폰 번호</small><strong>{taken.number.slice(0, 3)} {taken.number.slice(3)}</strong><small>계산할 때 직원에게 보여 주세요</small></p>
            : <div className="actions"><button type="button" className="btn" disabled={busy} onClick={press}>{busy ? '받는 중이에요' : '쿠폰 받기'}</button></div>}
          {error && <p className="note bad" role="alert">{error}</p>}
        </section>
      )}
      {page.coupon && <p className="footnote">이름이나 전화번호는 받지 않아요. 쿠폰은 한 번만 쓸 수 있어요.</p>}
    </>
  );
}
