'use client';
import { useCallback, useEffect, useState } from 'react';
import { cond, days, SITE } from '@/lib/event';
import { copy, post } from '@/lib/events';
import { dayLabel, timeLabel } from '@/lib/format';
import { toast } from './toast';
import { Barcode, Qr, spaced } from './codes';

export interface CouponPage { code: string; shop: string; benefit: string; head: string; min: number; cap: number | null; from: string; to: string; test: boolean; mine: boolean; need: number; taken: boolean }
interface Taken { number: string; usedAt: string | null; late: boolean; stamps: number; need: number; key: string | null }

export function EventGuest({ k, src, p, today }: { k: string; src: string; p: CouponPage; today: string }) {
  const key = `dangoltalk.e.${k}`; const [t, setT] = useState<Taken | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [stop, setStop] = useState<'' | 'ask' | 'done'>('');
  const kept = useCallback(() => { try { return localStorage.getItem(key); } catch { return null; } }, [key]);
  const take = useCallback(async (holder: string) => { const r = await post<Taken>('/api/guest', { do: 'take', key: k, holder, src }); if (r.ok) { setT(r.data); setError(''); } else setError(r.message); }, [k, src]);
  const press = async () => { const holder = kept() ?? crypto.randomUUID(); try { localStorage.setItem(key, holder); } catch { /* 저장 못 해도 번호는 보인다 */ } setBusy(true); await take(holder); setBusy(false); };
  useEffect(() => { try { if (!sessionStorage.getItem(`${key}.o`)) { sessionStorage.setItem(`${key}.o`, '1'); void post('/api/guest', { do: 'open', key: k, src }); } } catch { /* 세지 못해도 괜찮다 */ } let h = kept(); if (!h && p.taken) { h = crypto.randomUUID(); try { localStorage.setItem(key, h); } catch { /* 저장 못 해도 보인다 */ } } if (h) void take(h); }, [k, key, src, kept, take, p.taken]);
  // 계산대에서 쓰면 손님 화면도 '사용함'으로 바뀐다
  const live = !!t && !t.usedAt;
  useEffect(() => { if (!live) return; const run = () => { const h = kept(); if (h && document.visibilityState === 'visible') void take(h); }; const i = setInterval(run, 8000); document.addEventListener('visibilitychange', run); return () => { clearInterval(i); document.removeEventListener('visibilitychange', run); }; }, [live, kept, take]);
  const full = !!t && t.stamps >= t.need;
  const keep = async () => { const url = `${SITE}/e/${t!.key}`; const text = `${p.shop} 내 적립 카드`; if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (x) { if ((x as Error).name === 'AbortError') return; } } toast((await copy(url)) ? '내 카드 주소를 복사했어요. 나에게 보내 두세요' : '복사하지 못했어요'); };
  return (
    <>
      {p.test && <p className="tip">시험으로 보낸 쿠폰이에요.</p>}
      <figure className="ticket-card">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/art/${p.code}`} alt={`${p.shop} ${p.benefit}`} width={720} height={720} className={t?.usedAt ? 'spent' : undefined} />
        <figcaption aria-live="polite">
          <h1 className={t ? 'sr' : undefined}>{p.shop} {p.need ? `${p.need}번 오면 ` : ''}{p.benefit}</h1>
          {t?.usedAt ? <div className="spent-text"><b>사용한 쿠폰이에요</b><span className="note">{dayLabel(t.usedAt)} {timeLabel(t.usedAt)}</span></div>
            : t?.late ? <div className="spent-text"><b>기간이 끝난 쿠폰이에요</b></div>
            : t ? <>{p.need > 0 && <><ol className="stamps" aria-label={`도장 ${t.need}개 가운데 ${t.stamps}개`}>{Array.from({ length: t.need }, (_, i) => <li key={i} className={i < t.stamps ? 'on' : undefined}>{i + 1}</li>)}</ol><strong className="stamp-say">{full ? `다 모았어요! ${p.benefit}` : t.stamps ? `${t.need - t.stamps}번 더 오면 ${p.benefit}` : '첫 도장을 찍어 보세요'}</strong></>}<Qr value={t.number} label="계산대에서 찍는 QR" /><Barcode value={t.number} /><strong className="num8">{spaced(t.number)}</strong><span>{p.need > 0 && !full ? '계산할 때 보여 주면 도장을 찍어 드려요' : '계산할 때 이 화면을 보여 주세요'}</span>{t.key && <button type="button" className="btn light" onClick={keep}>내 카드 주소 저장하기</button>}{p.from > today && <span className="note warn">{p.from.replaceAll('-', '.')}부터 쓸 수 있어요</span>}</>
            : <button type="button" className="btn" disabled={busy} onClick={press}>{busy ? '받는 중이에요' : p.need ? '적립 쿠폰 받기' : '쿠폰 받기'}</button>}
          {error && <span className="note bad" role="alert">{error}</span>}
          <span className="note">{cond(p)}<br />{days(p)}</span>
        </figcaption></figure>
      <p className="footnote">이름과 전화번호를 묻지 않아요. {p.need ? '도장은 이 화면에 모여요. 카드 주소를 저장해 두면 휴대폰을 바꿔도 이어서 모을 수 있어요.' : '쿠폰은 한 번만 쓸 수 있어요. 이 화면은 받은 휴대폰에서 다시 열 수 있어요.'}</p>
      {p.mine && (stop === 'done' ? <p className="note" role="status">앞으로 {p.shop}의 쿠폰을 보내지 않을게요.</p> : stop === 'ask' ? <div className="actions"><button type="button" className="btn light" onClick={async () => { const r = await post('/api/guest', { do: 'stop', key: k }); if (r.ok) setStop('done'); else setError(r.message); }}>그만 받기</button><button type="button" className="btn text go" onClick={() => setStop('')}>계속 받기</button></div> : <button type="button" className="btn text go" onClick={() => setStop('ask')}>{p.shop} 쿠폰 그만 받기</button>)}
    </>
  );
}
