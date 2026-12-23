'use client';
import { useState } from 'react';
import { couponRate, kstDate, sentWithin, summarize } from '@/lib/core';
import { count, dayLabel, percent, won } from '@/lib/format';
import { useAppData } from '@/lib/store';
import { Empty, PageHead, Segment, later } from './ui';

type Period = '30' | '90' | 'all';

export function Results() {
  const { messages } = useAppData()!;
  const [period, setPeriod] = useState<Period>('30');
  const sent = sentWithin(messages, kstDate(new Date()), period === 'all' ? null : Number(period));
  const sum = summarize(sent);
  const top = Math.max(1, ...sent.map((m) => m.result?.sales ?? 0));

  return (
    <>
      <PageHead title="성과" action={<button type="button" className="btn" onClick={later('결과 적기', 5)}>결과 적기</button>}>
        쿠폰으로 확인된 것만 세요. 가게 전체 매출과는 달라요.
      </PageHead>
      <Segment label="기간 고르기" value={period} onChange={setPeriod} options={[['30', '최근 30일'], ['90', '최근 90일'], ['all', '전체']]} />
      {sent.length === 0 ? <Empty title="이 기간에 보낸 메시지가 없어요">메시지를 보낸 뒤 쿠폰 수와 매출을 적으면 여기서 비교할 수 있어요.</Empty> : (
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
