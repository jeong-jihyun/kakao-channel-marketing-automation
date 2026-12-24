'use client';
import { useState } from 'react';
import Link from 'next/link';
import { parseNumber } from '@/lib/check';
import { couponRate, kstDate, sentWithin, summarize } from '@/lib/core';
import { count, dayLabel, num, percent, timeLabel, won } from '@/lib/format';
import { useSends, withCoupons } from '@/lib/sends';
import { saveMessage, useAppData } from '@/lib/store';
import type { Message } from '@/lib/types';
import { toast } from './toast';
import { Empty, PageHead, Segment } from './ui';

type Period = '30' | '90' | 'all';

export function Results() {
  const { messages } = useAppData()!;
  const { sends } = useSends();
  const [period, setPeriod] = useState<Period>('30');
  const [edit, setEdit] = useState<string | null>(null);
  const sent = sentWithin(withCoupons(messages, sends), kstDate(new Date()), period === 'all' ? null : Number(period));
  const sum = summarize(sent);
  const top = Math.max(1, ...sent.map((m) => m.result?.sales ?? 0));
  const tests = sends.filter((s) => s.mode !== 'real' && s.status === 'sent' && s.coupon && messages.some((m) => m.id === s.message_id)).slice(0, 5);

  return (
    <>
      <PageHead title="성과" action={<Link className="btn" href="/results/coupon">쿠폰 쓰기</Link>}>
        쿠폰으로 확인된 것만 세요. 가게 전체 매출과는 달라요.
      </PageHead>
      {tests.length > 0 && (
        <section className="tests">
          <h2>시험 결과</h2>
          <ul className="rows">
            {tests.map((s) => (
              <li key={s.id}><Link href={`/messages/send?id=${s.message_id}`}><div><b>{s.title}</b>
                <small>{dayLabel(s.finished_at!)} {timeLabel(s.finished_at!)}, 받은 쿠폰 {num(s.taken)}장, 쓴 쿠폰 {num(s.used)}장</small></div><strong>{won(s.sales)}</strong></Link></li>
            ))}
          </ul>
          <p className="note">시험은 아래 합계에 넣지 않아요.</p>
        </section>
      )}
      <Segment label="기간 고르기" value={period} onChange={setPeriod} options={[['30', '최근 30일'], ['90', '최근 90일'], ['all', '전체']]} />
      {sent.length === 0 ? <Empty title="이 기간에 보낸 메시지가 없어요">메시지를 보내고 손님이 쿠폰을 쓰면 여기에 저절로 모여요.</Empty> : (
        <>
          <dl className="figures four">
            <div className="wide"><dt>쿠폰으로 생긴 매출</dt><dd>{won(sum.sales)}</dd></div>
            <div><dt>보낸 수</dt><dd>{count(sum.delivered, '건')}</dd></div>
            <div><dt>쓴 쿠폰</dt><dd>{count(sum.coupons, '장')}</dd></div>
            <div><dt>사용률</dt><dd>{percent(sum.rate)}</dd></div>
          </dl>
          <h2>메시지별 매출</h2>
          <ul className="bars">
            {sent.map((m) => {
              const r = m.result;
              return (
                <li key={m.id}>
                  <div className="card-top"><b>{m.name}</b><strong>{won(r?.sales ?? null)}</strong></div>
                  <div className="bar" aria-hidden><i style={{ width: `${((r?.sales ?? 0) / top) * 100}%` }} /></div>
                  <small>{dayLabel(m.sendAt!)}에 보냄, 쿠폰 {count(r?.coupons ?? null, '장')}, 사용률 {percent(couponRate(r?.coupons ?? null, r?.delivered ?? null))}</small>
                  <small>출처: {r?.source ?? '아직 적지 않음'}</small>
                  {edit === m.id ? <Edit m={m} original={messages.find((x) => x.id === m.id)!} close={() => setEdit(null)} />
                    : <button type="button" className="btn text go" onClick={() => setEdit(m.id)}>결과 고치기<span className="sr"> {m.name}</span></button>}
                </li>
              );
            })}
          </ul>
          <p className="footnote">사용률은 쓴 쿠폰을 보낸 수로 나눈 값이에요. 보낸 수를 모르는 메시지는 사용률 계산에서 빼요.</p>
        </>
      )}
    </>
  );
}

const NUMBERS = [['delivered', '보낸 수'], ['coupons', '쓴 쿠폰 수'], ['sales', '쿠폰으로 생긴 매출(원)']] as const;
function Edit({ m, original, close }: { m: Message; original: Message; close: () => void }) {
  const r = m.result;
  const [form, setForm] = useState({ delivered: r?.delivered?.toString() ?? '', coupons: r?.coupons?.toString() ?? '', sales: r?.sales?.toString() ?? '', source: original.result?.coupons != null || original.result?.sales != null ? original.result!.source : '' });
  const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = NUMBERS.map(([k]) => (form[k].trim() ? parseNumber(form[k]) : null));
    if (NUMBERS.some(([k], i) => form[k].trim() && (v[i] === null || !Number.isInteger(v[i])))) { setError('숫자로 적어 주세요. 모르는 칸은 비워 두세요'); return; }
    if (v[0] !== null && v[1] !== null && v[1] > v[0]) { setError('쓴 쿠폰이 보낸 수보다 많아요'); return; }
    const ok = saveMessage({ ...original, result: { delivered: v[0], coupons: v[1], sales: v[2], source: form.source.trim() || '직접 적음' } });
    toast(ok ? '결과를 저장했어요' : '이 브라우저에서는 저장할 수 없어요');
    if (ok) close();
  };
  return (
    <form onSubmit={submit} noValidate className="edit" aria-label={`${m.name} 결과`}>
      {NUMBERS.map(([k, label]) => <div className="field" key={k}><label htmlFor={`r-${k}`}>{label}</label><input id={`r-${k}`} inputMode="numeric" maxLength={12} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>)}
      <div className="field"><label htmlFor="r-source">어디서 확인했나요?</label><input id="r-source" maxLength={60} placeholder="예: 카카오 보고서와 매장 장부" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="form-foot"><button className="btn" type="submit">저장하기</button><button className="btn light" type="button" onClick={close}>닫기</button></div>
    </form>
  );
}
