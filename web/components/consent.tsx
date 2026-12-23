'use client';
import { useState } from 'react';
import { consentDeadline, consentStatus, kstDate, sumKnown } from '@/lib/core';
import { dateLabel, num } from '@/lib/format';
import { useAppData } from '@/lib/store';
import { ConsentBadge, Empty, PageHead, Segment, later } from './ui';

export function Consent() {
  const { consents } = useAppData()!;
  const [filter, setFilter] = useState<'all' | 'todo'>('all');
  const today = kstDate(new Date());
  const all = consents.map((b) => ({ b, s: consentStatus(b, today) }));
  const people = (ok: boolean) => num(sumKnown(all.filter((x) => (x.s === 'ok' || x.s === 'due') === ok).map((x) => x.b.count)) ?? 0);
  const todo = all.filter((x) => x.s !== 'ok');
  const list = filter === 'all' ? all : todo;

  return (
    <>
      <PageHead title="동의·대상" action={<button type="button" className="btn" onClick={later('동의 기록 추가', 6)}>동의 기록 추가</button>}>
        손님이 광고를 받겠다고 한 날부터 2년마다 다시 확인해야 해요.
      </PageHead>
      <dl className="figures two">
        <div><dt>동의가 확인된 손님</dt><dd>{people(true)}명</dd></div>
        <div><dt>확인되지 않은 손님</dt><dd>{people(false)}명</dd></div>
      </dl>
      <Segment label="동의 골라 보기" value={filter} onChange={setFilter} options={[['all', `전체 ${all.length}`], ['todo', `확인할 것 ${todo.length}`]]} />
      {list.length === 0 ? <Empty title="동의 기록이 없어요">언제 어디서 동의를 받았는지 적어 두면 2년이 되기 전에 알려 드려요.</Empty> : (
        <ul className="cards">
          {list.map(({ b, s }) => {
            const end = consentDeadline(b);
            return (
              <li key={b.id}>
                <div className="card-top"><b>{b.label}</b><ConsentBadge status={s} /></div>
                <dl className="pairs">
                  <div><dt>사람 수</dt><dd>{num(b.count)}명</dd></div>
                  <div><dt>동의한 날</dt><dd>{b.consentedAt ? dateLabel(b.consentedAt) : '기록 없음'}</dd></div>
                  <div><dt>받은 곳</dt><dd>{b.path}</dd></div>
                  <div><dt>동의 문구</dt><dd>{b.wording}</dd></div>
                  <div><dt>다시 확인</dt><dd>{end ? `${dateLabel(end)}까지` : '동의한 날을 몰라 정할 수 없어요'}</dd></div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      <p className="footnote">손님 이름이나 전화번호는 저장하지 않아요. 동의를 받은 날과 장소만 묶어서 적어요.</p>
    </>
  );
}
