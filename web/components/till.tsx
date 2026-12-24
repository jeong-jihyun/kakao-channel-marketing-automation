'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { parseNumber } from '@/lib/check';
import { cond, offOf, type Kind } from '@/lib/event';
import { post } from '@/lib/events';
import { dayLabel, num, timeLabel, won } from '@/lib/format';
import { spaced } from './codes';
import { toast } from './toast';

interface Found { state: 'ok' | 'stamp' | 'used' | 'early' | 'late' | 'none'; number: string; benefit: string; kind: Kind; val: number; gift: string; cap: number; min: number; from: string; to: string; usedAt: string | null; need: number; stamps: number; stampAt: string | null; just: boolean }
interface Stamped { number: string; stamps: number; need: number; benefit: string }
interface Done { number: string; pay: number; off: number; due: number; gift: string | null }
interface Recent { number: string; usedAt: string; amount: number; off: number; benefit: string }

export function Till({ till, shop, first }: { till: string; shop: string; first: Recent[] }) {
  const [number, setNumber] = useState(''); const [found, setFound] = useState<Found | null>(null); const [pay, setPay] = useState(''); const [done, setDone] = useState<Done | null>(null); const [put, setPut] = useState<Stamped | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [scan, setScan] = useState(false); const [recent, setRecent] = useState(first);
  const refresh = async () => { const r = await post<{ recent: Recent[] }>('/api/till', { do: 'recent', till }); if (r.ok) setRecent(r.data.recent); };
  const look = useCallback(async (raw: string) => {
    const n = raw.replace(/\D/g, ''); setScan(false); setDone(null); setPut(null); setFound(null); setNumber(n); setError('');
    if (n.length !== 8) { setError('쿠폰 번호는 숫자 8자리예요'); return; }
    setBusy(true); const r = await post<Found>('/api/till', { do: 'check', till, number: n }); setBusy(false);
    if (!r.ok) { setError(r.message); return; }
    setFound(r.data); setPay(''); if (r.data.state === 'ok') setTimeout(() => document.getElementById('t-pay')?.focus(), 50);
  }, [till]);
  const free = !!found?.need && found.kind === 'gift'; // 다 모은 무료 쿠폰은 다른 것을 안 사도 쓴다
  const stamp = async () => { setBusy(true); setError(''); const n = found!.number; const r = await post<Omit<Stamped, 'number'>>('/api/till', { do: 'stamp', till, number: n }); setBusy(false); if (!r.ok) { setError(r.message); return; } setPut({ ...r.data, number: n }); setFound(null); setNumber(''); };
  const unstamp = async (n: string) => { const r = await post('/api/till', { do: 'unstamp', till, number: n }); toast(r.ok ? '방금 찍은 도장을 뺐어요' : r.message); if (r.ok) setPut(null); };
  const spend = async (e: React.FormEvent) => {
    e.preventDefault(); const p = free && !pay.trim() ? 0 : parseNumber(pay);
    if (p === null || !Number.isInteger(p) || p < 0 || (p === 0 && !free)) { setError('결제 금액을 숫자로 적어 주세요'); return; }
    if (!found!.need && p < found!.min) { setError(`${num(found!.min)}원 이상 살 때만 쓸 수 있어요`); return; }
    setBusy(true); setError(''); const r = await post<Done>('/api/till', { do: 'use', till, number: found!.number, pay: p }); setBusy(false);
    if (!r.ok) { setError(r.message); if (r.code === 'USED') void look(found!.number); return; }
    setDone({ ...r.data, number: found!.number }); setFound(null); setNumber(''); void refresh();
  };
  const undo = async (n: string) => { const r = await post('/api/till', { do: 'undo', till, number: n }); toast(r.ok ? '쿠폰을 쓰기 전으로 되돌렸어요' : r.message); if (r.ok) { setDone(null); void refresh(); } };
  const p = parseNumber(pay); const cut = found && p !== null && (found.need > 0 || p >= found.min) && p > 0 ? offOf(found, p) : null;
  const no = found && found.state !== 'ok' && found.state !== 'stamp' ? { none: ['이 가게에서 만든 쿠폰이 아니에요', '번호를 다시 확인해 주세요. 손님이 아직 받지 않은 번호도 여기에 들어가요.'], used: ['이미 쓴 쿠폰이에요', found.usedAt ? `${dayLabel(found.usedAt)} ${timeLabel(found.usedAt)}에 썼어요.` : ''], early: ['아직 쓸 수 없는 쿠폰이에요', `${found.from?.replaceAll('-', '.')}부터 쓸 수 있어요.`], late: ['기간이 끝난 쿠폰이에요', `${found.to?.replaceAll('-', '.')}에 끝났어요.`] }[found.state as 'none'] : null;
  return (
    <>
      <div className="step-head"><span className="who">{shop} 계산대</span><h1>쿠폰을 확인해요</h1></div>
      {scan ? <Scanner onFound={look} onClose={(m) => { setScan(false); if (m) setError(m); }} /> : (
        <form onSubmit={(e) => { e.preventDefault(); void look(number); }}>
          <div className="field"><label htmlFor="t-number">쿠폰 번호 8자리</label><input id="t-number" className="big" inputMode="numeric" autoComplete="off" autoFocus maxLength={9} placeholder="0000 0000" value={number} onChange={(e) => { setNumber(e.target.value); setFound(null); setError(''); }} /></div>
          <div className="form-foot"><button className="btn" disabled={busy}>{busy && !found ? '확인하고 있어요' : '확인하기'}</button><button type="button" className="btn light" onClick={() => { setError(''); setScan(true); }}><ScanLine size={20} aria-hidden />QR 찍기</button></div>
        </form>
      )}
      <div aria-live="assertive">
        {no && <div className="verdict no"><b>받지 마세요</b><p>{no[0]}</p><p>{no[1]}</p></div>}
        {found?.state === 'ok' && <div className="verdict yes"><b>{found.benefit}, 쓸 수 있어요</b><p>{found.need ? `도장 ${found.need}개를 다 모은 쿠폰이에요.` : cond(found)}</p></div>}
        {found?.state === 'stamp' && <div className="verdict yes"><b>도장 {found.stamps} / {found.need}</b><p>{found.just ? `${timeLabel(found.stampAt!)}에 찍었어요. 한 번 올 때 1개라서 10분 안에는 다시 찍을 수 없어요.` : found.min ? `${num(found.min)}원 이상 샀으면 찍어 주세요.` : '도장 하나를 찍어 주세요.'}</p></div>}
        {put && <div className="verdict yes"><b>{put.stamps >= put.need ? '도장을 다 모았어요!' : `도장 ${put.stamps}개째예요`}</b><p>{put.stamps >= put.need ? `이제 ${put.benefit} 쿠폰으로 쓸 수 있어요.` : `${put.need - put.stamps}번 더 오면 ${put.benefit}`}</p><div className="actions gap">{put.stamps >= put.need && <button type="button" className="btn light" onClick={() => look(put.number)}>지금 쓰기</button>}<button type="button" className="btn light" onClick={() => unstamp(put.number)}>잘못 찍었어요, 빼기</button></div></div>}
        {done && <div className="verdict yes"><b>{done.gift ? `${done.gift} 드리세요` : `${won(done.due)} 받으세요`}</b><p>{done.gift ? (done.pay ? `${won(done.pay)}은 그대로 받아요.` : '따로 받을 돈은 없어요.') : `${won(done.pay)}에서 ${won(done.off)}을 뺐어요.`} 이 쿠폰은 다시 쓸 수 없어요.</p><button type="button" className="btn light" onClick={() => undo(done.number)}>잘못 눌렀어요, 되돌리기</button></div>}
      </div>
      {found?.state === 'stamp' && !found.just && <div className="form-foot"><button type="button" className="btn" disabled={busy} onClick={stamp}>{busy ? '찍고 있어요' : '도장 찍기'}</button></div>}
      {found?.state === 'ok' && <form onSubmit={spend}><div className="field"><label htmlFor="t-pay">{free ? '함께 산 금액 (없으면 비워 두세요)' : '손님이 산 금액'}</label><div className="unit"><input id="t-pay" className="big" inputMode="numeric" autoComplete="off" maxLength={11} value={pay} onChange={(e) => { setPay(e.target.value); setError(''); }} /><span aria-hidden>원</span></div><small>{cut === null ? (free ? `${found.gift}은 빼고 적어요` : '쿠폰을 빼기 전 금액이에요') : found.kind === 'gift' ? `${found.gift}을 드리고 ${won(p)}을 받아요` : `${won(cut)}을 빼고 ${won(p! - cut)}을 받아요`}</small></div><div className="form-foot"><button className="btn" disabled={busy}>{busy ? '처리하고 있어요' : '쿠폰 쓰기'}</button></div></form>}
      {error && <p className="note bad" role="alert">{error}</p>}
      {recent.length > 0 && <section className="block"><h2>방금 쓴 쿠폰</h2><ul className="log">{recent.map((r) => <li key={r.number}><b>{r.benefit}</b><small>{spaced(r.number)}, {timeLabel(r.usedAt)}, {won(r.amount)} 받음</small></li>)}</ul></section>}
      <p className="footnote">이 주소를 아는 사람은 쿠폰을 쓸 수 있어요. 가게에서 일하는 사람에게만 알려 주세요.</p>
    </>
  );
}

function Scanner({ onFound, onClose }: { onFound: (n: string) => void; onClose: (message?: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const close = useRef(onClose); const hit = useRef(onFound); useEffect(() => { close.current = onClose; hit.current = onFound; });
  useEffect(() => {
    let on = true; let stream: MediaStream | null = null; let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      try {
        const [{ default: jsQR }, s] = await Promise.all([import('jsqr'), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })]);
        stream = s; if (!on) { s.getTracks().forEach((x) => x.stop()); return; }
        const v = video.current!; v.srcObject = s; await v.play();
        const c = document.createElement('canvas'); const g = c.getContext('2d', { willReadFrequently: true })!;
        const read = () => {
          if (!on) return;
          if (v.videoWidth) { const k = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height); const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (r && /^\d{8}$/.test(r.data)) { hit.current(r.data); return; } }
          timer = setTimeout(read, 150);
        };
        read();
      } catch { if (on) close.current('카메라를 열지 못했어요. 카메라를 허용하거나 번호를 직접 넣어 주세요'); }
    })();
    return () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((x) => x.stop()); };
  }, []);
  return <div className="scanner"><video ref={video} muted playsInline aria-label="카메라 화면" /><p className="note">손님 쿠폰의 네모난 QR을 가운데에 맞춰 주세요.</p><button type="button" className="btn light" onClick={() => onClose()}>번호로 넣기</button></div>;
}
