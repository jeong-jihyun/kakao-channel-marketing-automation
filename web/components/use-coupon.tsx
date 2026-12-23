'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { parseNumber } from '@/lib/check';
import { won } from '@/lib/format';
import { undoCoupon, useCoupon as spend } from '@/lib/sends';
import { toast } from './toast';
import { PageHead } from './ui';

export function UseCoupon() {
  const [number, setNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<{ at: 'number' | 'amount'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ number: string; amount: number } | null>(null);
  const wrong = (at: 'number' | 'amount', text: string) => { setError({ at, text }); document.getElementById(`u-${at}`)?.focus(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = number.replace(/\D/g, '');
    const a = parseNumber(amount);
    if (n.length !== 6) return wrong('number', '손님 화면에 보이는 숫자 6자리를 적어 주세요');
    if (a === null || !Number.isInteger(a) || a > 100_000_000) return wrong('amount', '받은 돈을 숫자로 적어 주세요. 없으면 0을 적어 주세요');
    setBusy(true); setError(null);
    const fail = await spend(n, a);
    setBusy(false);
    if (fail) return wrong('number', fail);
    setDone({ number: n, amount: a }); setNumber(''); setAmount('');
  };
  const undo = async () => {
    const fail = await undoCoupon(done!.number);
    if (fail) { toast(fail); return; }
    setNumber(done!.number); setAmount(String(done!.amount)); setDone(null);
    toast('쿠폰을 쓰기 전으로 되돌렸어요');
  };

  return (
    <>
      <Link href="/results" className="back"><ChevronLeft size={20} aria-hidden />성과</Link>
      <PageHead title="쿠폰 쓰기">손님이 보여 준 번호를 넣으면 성과에 저절로 기록돼요.</PageHead>
      {done ? (
        <section className="box" role="status">
          <h2>쿠폰을 처리했어요</h2>
          <p>{done.number.slice(0, 3)} {done.number.slice(3)}, 받은 돈 {won(done.amount)}</p>
          <div className="actions">
            <Link className="btn" href="/results">성과 보기</Link>
            <button type="button" className="btn light" onClick={() => setDone(null)}>다음 쿠폰</button>
            <button type="button" className="btn text" onClick={undo}>되돌리기</button>
          </div>
        </section>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="u-number">쿠폰 번호</label>
            <input id="u-number" className="big" inputMode="numeric" autoComplete="off" maxLength={8} placeholder="000 000" value={number} aria-invalid={error?.at === 'number'} aria-describedby="u-number-h" onChange={(e) => setNumber(e.target.value)} />
            <small id="u-number-h" className={error?.at === 'number' ? 'err' : undefined}>{error?.at === 'number' ? error.text : '손님 화면에 보이는 숫자 6자리예요'}</small>
          </div>
          <div className="field">
            <label htmlFor="u-amount">이 손님에게 받은 돈(원)</label>
            <input id="u-amount" inputMode="numeric" autoComplete="off" maxLength={11} placeholder="예: 12,000" value={amount} aria-invalid={error?.at === 'amount'} aria-describedby="u-amount-h" onChange={(e) => setAmount(e.target.value)} />
            <small id="u-amount-h" className={error?.at === 'amount' ? 'err' : undefined}>{error?.at === 'amount' ? error.text : '쿠폰으로 생긴 매출에 더해져요'}</small>
          </div>
          <div className="form-foot"><button className="btn" type="submit" disabled={busy}>{busy ? '확인하는 중이에요' : '쿠폰 쓰기'}</button></div>
        </form>
      )}
    </>
  );
}
