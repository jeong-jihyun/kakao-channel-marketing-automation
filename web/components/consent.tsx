'use client';
import { useState } from 'react';
import { consentDeadline, consentStatus, kstDate, sumKnown } from '@/lib/core';
import { dateLabel, num } from '@/lib/format';
import { parseNumber } from '@/lib/check';
import { removeConsent, saveConsent, useAppData } from '@/lib/store';
import { toast } from './toast';
import { ConsentBadge, Empty, PageHead, Segment } from './ui';

export function Consent() {
  const { consents } = useAppData()!;
  const [filter, setFilter] = useState<'all' | 'todo'>('all');
  const [adding, setAdding] = useState(false);
  const today = kstDate(new Date());
  const all = consents.map((b) => ({ b, s: consentStatus(b, today) }));
  const people = (ok: boolean) => num(sumKnown(all.filter((x) => (x.s === 'ok' || x.s === 'due') === ok).map((x) => x.b.count)) ?? 0);
  const todo = all.filter((x) => x.s !== 'ok');
  const list = filter === 'all' ? all : todo;

  return (
    <>
      <PageHead title="동의·대상" action={!adding && <button type="button" className="btn" onClick={() => setAdding(true)}>동의 기록 추가</button>}>
        손님이 광고를 받겠다고 한 날부터 2년마다 다시 확인해야 해요.
      </PageHead>
      {adding && <Add today={today} close={() => setAdding(false)} />}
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
                <div className="actions">
                  {s !== 'ok' && b.consentedAt && <button type="button" className="btn light" onClick={() => { saveConsent({ ...b, confirmedAt: today }); toast('오늘 다시 확인한 것으로 적었어요', { label: '되돌리기', run: () => saveConsent(b) }); }}>오늘 다시 확인했어요</button>}
                  <button type="button" className="btn text" onClick={() => { const undo = removeConsent(b.id); toast('동의 기록을 지웠어요', { label: '되돌리기', run: undo }); }}>지우기<span className="sr"> {b.label}</span></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="footnote">손님 이름이나 전화번호는 저장하지 않아요. 동의를 받은 날과 장소만 묶어서 적어요.</p>
    </>
  );
}

function Add({ today, close }: { today: string; close: () => void }) {
  const [f, setF] = useState({ label: '', path: '', wording: '', count: '', date: today });
  const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseNumber(f.count);
    if (!f.label.trim()) { setError('무엇으로 받은 동의인지 적어 주세요'); return; }
    if (n === null || !Number.isInteger(n) || n < 1) { setError('사람 수를 숫자로 적어 주세요'); return; }
    if (f.date > today) { setError('동의한 날은 오늘까지만 고를 수 있어요'); return; }
    const ok = saveConsent({ id: crypto.randomUUID(), label: f.label.trim(), path: f.path.trim() || '기록 없음', wording: f.wording.trim() || '기록 없음', count: n, consentedAt: f.date || null, confirmedAt: null });
    toast(ok ? '동의 기록을 더했어요' : '이 브라우저에서는 저장할 수 없어요');
    if (ok) close();
  };
  const text = (k: 'label' | 'path' | 'wording', label: string, hint: string) => <div className="field"><label htmlFor={`a-${k}`}>{label}</label><input id={`a-${k}`} maxLength={40} placeholder={hint} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  return (
    <form className="edit add" onSubmit={submit} noValidate aria-label="동의 기록 추가">
      {text('label', '무엇으로 받은 동의인가요?', '예: 계산대 QR로 받은 동의')}
      <div className="field"><label htmlFor="a-count">사람 수</label><input id="a-count" inputMode="numeric" maxLength={9} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></div>
      <div className="field"><label htmlFor="a-date">동의한 날</label><input id="a-date" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /><small>모르면 비워 두세요. 확인이 필요한 기록으로 남아요</small></div>
      {text('path', '받은 곳', '예: 매장 QR 신청서')}
      {text('wording', '동의 문구', '예: 2026년 12월 문구')}
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="form-foot"><button className="btn" type="submit">저장하기</button><button className="btn light" type="button" onClick={close}>닫기</button></div>
    </form>
  );
}
