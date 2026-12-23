'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { cost, parseNumber, remaining, runCheck } from '@/lib/check';
import { kstDate } from '@/lib/core';
import { dayLabel, num, timeLabel, untilLabel, won } from '@/lib/format';
import { activeSend, cancelSend, schedule, useSends, type Send } from '@/lib/sends';
import { markSent, useAppData } from '@/lib/store';
import type { AppData, Message } from '@/lib/types';
import { toast } from './toast';
import { Badge, Empty, PageHead } from './ui';

export function SendPage() {
  const data = useAppData()!;
  const id = useSearchParams().get('id');
  const m = data.messages.find((x) => x.id === id);
  return (
    <>
      <Link href={m ? `/messages?id=${m.id}` : '/messages'} className="back"><ChevronLeft size={20} aria-hidden />메시지 목록</Link>
      {m ? <Body m={m} data={data} /> : <Empty title="메시지를 찾을 수 없어요">지웠거나 다른 기기에서 쓴 메시지일 수 있어요.</Empty>}
    </>
  );
}

const when = (iso: string) => `${dayLabel(iso)} ${timeLabel(iso)}`;

function Body({ m, data }: { m: Message; data: AppData }) {
  const sends = useSends();
  const now = new Date();
  const left = remaining(runCheck(m, { store: data.store, consents: data.consents, messages: data.messages, now }));
  const active = activeSend(sends, m.id);
  const history = sends.sends.filter((s) => s.message_id === m.id && s !== active);
  return (
    <>
      <PageHead title="보내기">{m.name}</PageHead>
      <div className="cols">
        <div className="stack">
          {active ? <Waiting s={active} />
            : m.state === 'sent' ? <p className="note plain">이미 보낸 메시지예요. 다시 보내려면 목록에서 &apos;복사해서 새로 쓰기&apos;를 눌러 주세요.</p>
            : m.state !== 'ready' || left.length > 0
              ? <section className="panel"><h2>점검이 남았어요</h2><p>{left.length ? left.map((i) => i.label).join(', ') : '점검을 마치면 보낼 수 있어요'}</p><Link className="btn" href={`/messages/check?id=${m.id}`}>점검하기</Link></section>
              : <Ready m={m} data={data} connected={sends.connected} />}
          {history.length > 0 && <History list={history} />}
        </div>
        <section className="panel">
          <h2>손님이 받을 메시지</h2>
          <div className="letter">{m.kind === 'ad' && <small className="ad-mark">(광고) {data.store.sender || data.store.name}</small>}<b>{m.title}</b><p>{m.body}</p>{m.kind === 'ad' && <small className="ad-mark">수신거부 안내</small>}</div>
          {m.kind === 'ad' && <p><small>(광고) 표시와 수신거부 안내는 카카오가 붙여요. 실제 모양은 카카오톡 화면과 조금 달라요.</small></p>}
        </section>
      </div>
    </>
  );
}

function Waiting({ s }: { s: Send }) {
  const [busy, setBusy] = useState(false);
  const test = s.mode === 'test';
  const due = Date.parse(s.send_at) <= Date.now();
  const cancel = async () => { setBusy(true); const e = await cancelSend(s.id); setBusy(false); toast(e ?? '예약을 취소했어요'); };
  return (
    <section className="board" aria-label="예약된 발송" aria-live="polite">
      <div className="board-face">
        <p className="board-when">{when(s.send_at)}<span>{untilLabel(s.send_at, kstDate(new Date()))}</span></p>
        <h2>{s.status === 'sending' ? '지금 보내고 있어요' : due ? '곧 나가요. 1분 안에 보내요' : test ? '이 시각에 시험 발송해요' : '이 시각에 저절로 나가요'}</h2>
        <p className="board-to">{test ? '시험이라 손님에게는 가지 않아요' : '채널 친구 전체에게 보내요. 앱을 꺼도 나가요'}</p>
        <div className="board-foot"><span />{s.status === 'scheduled' && <button type="button" className="btn yellow" disabled={busy} onClick={cancel}>예약 취소</button>}</div>
      </div>
      <div className="board-legs" aria-hidden><i /><i /></div>
    </section>
  );
}

function Ready({ m, data, connected }: { m: Message; data: AppData; connected: string | null }) {
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'later' | 'now' | null>(null);
  const run = async (mode: 'test' | 'real', at: string | null, done: string) => {
    setBusy(true);
    const e = await schedule(m, mode, at);
    setBusy(false); setAsk(null);
    toast(e ?? done);
  };
  const price = cost(parseNumber(data.store.unitPrice), m.people ?? null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${m.title}\n\n${m.body}`); toast('문구를 복사했어요'); } catch { toast('복사하지 못했어요. 글을 길게 눌러 복사해 주세요'); }
  };
  return (
    <>
      <section className="panel">
        <h2>자동으로 보내기</h2>
        <p>{when(m.sendAt!)}에 채널 친구 전체에게 저절로 나가요. 앱을 꺼도 괜찮아요.</p>
        {connected ? ask ? (
          <div className="confirm-box" role="alertdialog" aria-label="보내기 확인">
            <b>{ask === 'now' ? '지금 바로 보낼까요?' : '이대로 예약할까요?'}</b>
            <p>실제 손님에게 가고, 나간 뒤에는 되돌릴 수 없어요. {m.people ? `${num(m.people)}명, ` : ''}{price === null ? '예상 비용은 계산할 수 없어요.' : `예상 비용 ${won(price)}.`}</p>
            <div className="actions">
              <button type="button" className="btn" disabled={busy} onClick={() => run('real', ask === 'now' ? null : m.sendAt, ask === 'now' ? '보내기 시작했어요' : '예약했어요')}>{ask === 'now' ? '네, 지금 보내요' : '네, 예약해요'}</button>
              <button type="button" className="btn light" disabled={busy} onClick={() => setAsk(null)}>아니요</button>
            </div>
          </div>
        ) : (
          <div className="actions gap"><button type="button" className="btn" onClick={() => setAsk('later')}>자동 발송 예약</button><button type="button" className="btn light" onClick={() => setAsk('now')}>지금 보내기</button></div>
        ) : (
          <>
            <p className="note warn">실제로 보내려면 발송 업체를 한 번 연결해야 해요.</p>
            <div className="actions gap"><Link className="btn" href="/my#connect">발송 연결하기</Link></div>
          </>
        )}
      </section>
      <section className="panel">
        <h2>먼저 시험해 보기</h2>
        <p>예약부터 자동으로 나가는 것까지 똑같이 움직여요. 손님에게는 가지 않고 돈도 들지 않아요.</p>
        <div className="actions gap">
          <button type="button" className="btn light" disabled={busy} onClick={() => run('test', null, '시험 발송을 시작했어요')}>지금 시험하기</button>
          <button type="button" className="btn light" disabled={busy} onClick={() => run('test', m.sendAt, '시험 예약을 했어요')}>예약 시각에 시험하기</button>
        </div>
      </section>
      <details className="manual">
        <summary>카카오 화면에서 직접 보낼래요</summary>
        <p>문구를 복사해 카카오톡 채널 관리자센터에 붙여 넣으세요. 광고라면 &apos;광고성 메시지&apos;를 골라야 해요.</p>
        <div className="actions"><button type="button" className="btn light" onClick={copy}>문구 복사</button><a className="btn light" href="https://center-pf.kakao.com/" target="_blank" rel="noreferrer">관리자센터 열기</a>
          <button type="button" className="btn text brown" onClick={() => { markSent(m.id, new Date().toISOString()); toast('보냈다고 표시했어요'); }}>보냈다고 표시하기</button></div>
      </details>
    </>
  );
}

const ERRORS: Record<string, string> = { LATE: '정한 시각에 보내지 못해 멈췄어요. 늦게 보내지는 않았어요', NO_ANSWER: '발송 업체에서 답을 받지 못했어요' };
function History({ list }: { list: Send[] }) {
  return (
    <section>
      <h2>발송 내역</h2>
      <ul className="rows log">
        {list.map((s) => (
          <li key={s.id}>
            <SendBadge s={s} />
            <b>{s.finished_at ? when(s.finished_at) : when(s.send_at)}</b>
            {s.error && <small>{ERRORS[s.error] ?? s.error}</small>}
            {s.status === 'unknown' && <small>이미 나갔을 수 있어서 다시 보내지 않았어요. 업체 화면에서 확인해 주세요</small>}
            {s.status === 'sent' && s.mode === 'test' && <small>예약, 자동 실행, 기록까지 잘 됐어요</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SendBadge({ s }: { s: Send }) {
  const test = s.mode === 'test' ? '시험 ' : '';
  switch (s.status) {
    case 'scheduled': return <Badge tone="warn">{test || '자동 '}발송 예약됨</Badge>;
    case 'sending': return <Badge tone="warn">보내는 중</Badge>;
    case 'sent': return <Badge tone="ok">{test ? '시험 발송 성공' : '보냄'}</Badge>;
    case 'failed': return <Badge tone="bad">{test}발송 실패</Badge>;
    case 'unknown': return <Badge tone="bad" unknown>나갔는지 모름</Badge>;
    default: return <Badge tone="plain">{test}예약 취소함</Badge>;
  }
}
