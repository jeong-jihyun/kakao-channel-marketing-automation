'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, CircleAlert, CircleCheck, CircleHelp } from 'lucide-react';
import { applyCheck, cost, monthCost, parseNumber, remaining, runCheck, suggestTimes, type Item } from '@/lib/check';
import { kstDate } from '@/lib/core';
import { dayLabel, timeLabel, won } from '@/lib/format';
import { activeSend, useSends } from '@/lib/sends';
import { saveMessage, saveStore, useAppData } from '@/lib/store';
import type { AppData, Message } from '@/lib/types';
import { toIso } from '@/lib/writing';
import { toast } from './toast';
import { Empty, PageHead } from './ui';

const MARK = { ok: [CircleCheck, '됐어요'], bad: [CircleAlert, '고쳐야 해요'], ask: [CircleHelp, '확인해 주세요'], warn: [CircleAlert, '참고하세요'] } as const;

export function Check() {
  const data = useAppData()!;
  const id = useSearchParams().get('id');
  const m = data.messages.find((x) => x.id === id);
  const locked = activeSend(useSends(), id ?? '');
  return (
    <>
      <Link href={m ? `/messages?id=${m.id}` : '/messages'} className="back"><ChevronLeft size={20} aria-hidden />메시지 목록</Link>
      {!m ? <Empty title="메시지를 찾을 수 없어요">지웠거나 다른 기기에서 쓴 메시지일 수 있어요.</Empty>
        : m.state === 'sent' ? <Empty title="이미 보낸 메시지예요">보내기 전 메시지만 점검할 수 있어요.</Empty>
        : locked ? <Empty title="예약된 메시지예요">바꾸려면 먼저 예약을 취소해 주세요. <Link className="link" href={`/messages/send?id=${m.id}`}>예약 보기</Link></Empty>
        : <Body m={m} data={data} />}
    </>
  );
}

function Body({ m, data }: { m: Message; data: AppData }) {
  const router = useRouter();
  const ctx = { store: data.store, consents: data.consents, messages: data.messages, now: new Date() };
  const items = runCheck(m, ctx);
  const left = remaining(items);

  /** 바꾸면 바로 저장한다. 준비가 끝난 메시지도 바꾸면 다시 점검이 필요한 상태가 된다. */
  const change = (patch: Partial<Message>) => {
    const next = { ...m, ...patch, updatedAt: new Date().toISOString() };
    if (!saveMessage(applyCheck(next, runCheck(next, ctx), false))) toast('이 브라우저에서는 저장할 수 없어요');
  };
  const finish = () => {
    saveMessage(applyCheck(m, items, true));
    toast('점검을 마쳤어요');
    router.push(`/messages/send?id=${m.id}`);
  };

  return (
    <>
      <PageHead title="보내기 전 점검">{m.name}</PageHead>
      <div className="cols">
        <div>
          <ul className="checks">
            {items.map((i) => {
              const [Icon, word] = MARK[i.status];
              return (
                <li key={i.id} className={i.status}>
                  <Icon size={24} aria-hidden />
                  <div><b>{i.label}<span>{word}</span></b><p>{i.detail}</p><Fix item={i} m={m} data={data} change={change} /></div>
                </li>
              );
            })}
          </ul>
          <div className="check-foot">
            {m.state === 'ready' && left.length === 0
              ? <Link className="btn" href={`/messages/send?id=${m.id}`}>보내러 가기</Link>
              : <button type="button" className="btn" disabled={left.length > 0} onClick={finish}>{left.length ? `${left.length}가지가 남았어요` : '점검 마치기'}</button>}
            <p>빠뜨린 것을 찾는 점검이에요. 법에 맞는지 보증하지는 않아요.</p>
          </div>
        </div>
        <div className="stack">
          <section className="panel">
            <h2>메시지</h2>
            <div className="letter"><b>{m.title}</b><p>{m.body}</p></div>
            <Link className="btn light" href={`/messages/write?id=${m.id}`}>글 고치기</Link>
          </section>
          <Cost key={m.id} m={m} data={data} change={(people) => { if (people !== (m.people ?? null)) saveMessage({ ...m, people }); }} />
        </div>
      </div>
    </>
  );
}

function Fix({ item, m, data, change }: { item: Item; m: Message; data: AppData; change: (p: Partial<Message>) => void }) {
  const confirm = (key: 'consent' | 'notAd', text: string) => (
    <label className="confirm"><input type="checkbox" checked={!!m.check?.[key]} onChange={(e) => change({ check: { ...m.check, [key]: e.target.checked } })} />{text}</label>
  );
  switch (item.id) {
    case 'blank': return item.status === 'bad' ? <div className="fix"><Link className="btn light" href={`/messages/write?id=${m.id}`}>글 고치기</Link></div> : null;
    case 'kind': return item.status === 'ok' && !m.check?.notAd ? null : <>{confirm('notAd', '광고가 아니라 꼭 알려야 할 안내예요')}
      <div className="fix"><button type="button" className="btn light" onClick={() => change({ kind: 'ad', check: {} })}>광고 메시지로 바꾸기</button></div></>;
    case 'sender': return item.status === 'bad' ? <Sender data={data} /> : null;
    case 'consent': return confirm('consent', '광고를 받겠다고 한 손님에게만 보낼게요');
    case 'time': return <Time m={m} bad={item.status === 'bad'} change={change} />;
    default: return null;
  }
}

function Sender({ data }: { data: AppData }) {
  const [sender, setSender] = useState(data.store.sender || data.store.name);
  const [phone, setPhone] = useState(data.store.phone);
  const [error, setError] = useState('');
  const save = () => {
    if (!sender.trim()) { setError('이름을 적어 주세요'); return; }
    if (!/^\d{8,12}$/.test(phone.replace(/[-\s]/g, ''))) { setError('연락처를 숫자 8~12자리로 적어 주세요'); return; }
    saveStore({ ...data.store, sender: sender.trim(), phone: phone.trim() });
    toast('보내는 사람 정보를 저장했어요');
  };
  return (
    <>
      <div className="fix">
        <div className="field"><input aria-label="보내는 사람 이름" placeholder="가게나 회사 이름" maxLength={40} value={sender} onChange={(e) => setSender(e.target.value)} /></div>
        <div className="field"><input aria-label="보내는 사람 연락처" type="tel" placeholder="연락처" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <button type="button" className="btn light" onClick={save}>저장하기</button>
      </div>
      {error && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 600 }}>{error}</p>}
    </>
  );
}

function Time({ m, bad, change }: { m: Message; bad: boolean; change: (p: Partial<Message>) => void }) {
  const [edit, setEdit] = useState(false);
  const local = m.sendAt ? new Date(Date.parse(m.sendAt) + 9 * 3600_000).toISOString() : '';
  const [date, setDate] = useState(local.slice(0, 10));
  const [time, setTime] = useState(local.slice(11, 16));
  const now = new Date();
  const pick = (iso: string) => { change({ sendAt: iso }); setEdit(false); setDate(kstDate(iso)); setTime(timeLabel(iso)); };
  return (
    <>
      {m.sendAt && <p style={{ color: 'var(--ink)', fontWeight: 650 }}>{dayLabel(m.sendAt)} {timeLabel(m.sendAt)}</p>}
      <div className="fix">
        {bad && suggestTimes(m.sendAt, now).map((t) => <button key={t} type="button" className="btn light" onClick={() => pick(t)}>{dayLabel(t)} {timeLabel(t)}</button>)}
        {!edit && <button type="button" className="btn text brown" onClick={() => setEdit(true)}>직접 고르기</button>}
        {edit && <>
          <div className="two-in field">
            <input type="date" aria-label="보낼 날짜" min={kstDate(now)} value={date} onChange={(e) => setDate(e.target.value)} />
            <input type="time" step={300} aria-label="보낼 시각" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <button type="button" className="btn light" disabled={!date || !time} onClick={() => pick(toIso({ date, time })!)}>이 시각으로 정하기</button>
        </>}
      </div>
    </>
  );
}

function Cost({ m, data, change }: { m: Message; data: AppData; change: (people: number | null) => void }) {
  const [people, setPeople] = useState(m.people?.toString() ?? '');
  const s = data.store;
  const [unit, setUnit] = useState(s.unitPrice);
  const [budget, setBudget] = useState(s.budget);
  const [source, setSource] = useState(s.priceSource);
  const unitN = parseNumber(unit);
  const budgetN = parseNumber(budget);
  const peopleN = parseNumber(people);
  const mine = cost(unitN, peopleN);
  const bad = (v: string) => v.trim() !== '' && parseNumber(v) === null;
  const month = m.sendAt ? kstDate(m.sendAt).slice(0, 7) : null;
  const all = month ? monthCost(data.messages.map((x) => (x.id === m.id ? { ...x, people: peopleN } : x)), month, unitN) : null;
  const keep = () => { if (unit !== s.unitPrice || budget !== s.budget || source !== s.priceSource) saveStore({ ...s, unitPrice: unit.trim(), budget: budget.trim(), priceSource: source.trim() }); };
  return (
    <section className="panel" aria-label="예상 비용">
      <h2>예상 비용</h2>
      <div className="two-in even">
        <Num id="c-people" label="보낼 사람 수" value={people} bad={bad(people)} set={setPeople} done={() => change(peopleN === null ? null : Math.round(peopleN))} />
        <Num id="c-unit" label="한 건 값(원)" value={unit} bad={bad(unit)} set={setUnit} done={keep} />
      </div>
      <div className="field"><label htmlFor="c-source">값을 확인한 곳</label>
        <input id="c-source" maxLength={60} placeholder="예: 샌드고 요금표, 12월 24일" value={source} onChange={(e) => setSource(e.target.value)} onBlur={keep} /></div>
      <Num id="c-budget" label="한 달 예산(원)" value={budget} bad={bad(budget)} set={setBudget} done={keep} />
      <div className="sum"><span>이 메시지</span><strong>{mine === null ? '계산할 수 없어요' : won(mine)}</strong></div>
      {all && all.total !== null && <div className="sum"><span>{Number(month!.slice(5))}월 전체</span><strong>{won(all.total)}</strong></div>}
      {mine === null && <p><small>보낼 사람 수와 한 건 값을 적으면 계산해요. 값은 발송 업체 요금표에 나온 것을 적어 주세요.</small></p>}
      {all && all.total !== null && all.unknown > 0 && <p><small>사람 수를 모르는 메시지 {all.unknown}개는 빠져 있어요.</small></p>}
      {all && all.total !== null && budgetN !== null && all.total > budgetN && <p className="note warn">한 달 예산보다 {won(all.total - budgetN)} 많아요</p>}
    </section>
  );
}

function Num({ id, label, value, bad, set, done }: { id: string; label: string; value: string; bad: boolean; set: (v: string) => void; done: () => void }) {
  return (
    <div className="field"><label htmlFor={id}>{label}</label>
      <input id={id} inputMode="decimal" maxLength={12} value={value} aria-invalid={bad} onChange={(e) => set(e.target.value)} onBlur={done} />
      {bad && <small className="err">숫자로 적어 주세요</small>}</div>
  );
}
