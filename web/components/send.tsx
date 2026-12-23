'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cost, parseNumber, remaining, runCheck } from '@/lib/check';
import { kstDate } from '@/lib/core';
import { dayLabel, num, timeLabel, untilLabel, won } from '@/lib/format';
import { activeSend, cancelSend, doneSend, schedule, useSends, type Mode, type Send } from '@/lib/sends';
import { markSent, useAppData } from '@/lib/store';
import type { AppData, Message } from '@/lib/types';
import { KakaoResult } from './kakao';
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
  const done = active ? null : doneSend(sends, m);
  return (
    <>
      <KakaoResult />
      <PageHead title="보내기">{m.name}</PageHead>
      <div className="cols">
        <div className="stack">
          {done && <Journey s={done} />}
          {active ? <Waiting s={active} />
            : m.state === 'sent' ? <p className="note plain">이미 보낸 메시지예요. 다시 보내려면 목록에서 &apos;복사해서 새로 쓰기&apos;를 눌러 주세요.</p>
            : m.state !== 'ready' || left.length > 0
              ? <section className="panel"><h2>점검이 남았어요</h2><p>{left.length ? left.map((i) => i.label).join(', ') : '점검을 마치면 보낼 수 있어요'}</p><Link className="btn" href={`/messages/check?id=${m.id}`}>점검하기</Link></section>
              : <Ready m={m} data={data} connected={sends.connected} kakao={sends.kakaoReady ? (sends.kakao ? 'on' : 'off') : null} again={!!done} />}
          {history.length > 0 && <History list={history} />}
        </div>
        <section className="panel">
          <h2>손님이 받을 메시지</h2>
          <div className="letter">{m.kind === 'ad' && <small className="ad-mark">(광고) {data.store.sender || data.store.name}</small>}<b>{m.title}</b><p>{m.body}</p>{m.coupon && <p><b>쿠폰: {m.coupon}</b></p>}{m.kind === 'ad' && <small className="ad-mark">수신거부 안내</small>}</div>
          {m.kind === 'ad' && <p><small>(광고) 표시와 수신거부 안내는 카카오가 붙여요. 실제 모양은 카카오톡 화면과 조금 달라요.</small></p>}
        </section>
      </div>
    </>
  );
}

function Waiting({ s }: { s: Send }) {
  const [busy, setBusy] = useState(false);
  const test = s.mode === 'test';
  const me = s.mode === 'me';
  const due = Date.parse(s.send_at) <= Date.now();
  const cancel = async () => { setBusy(true); const e = await cancelSend(s.id); setBusy(false); toast(e ?? '예약을 취소했어요'); };
  return (
    <section className="box" aria-label="예약된 발송" aria-live="polite">
      <p className="slot">{when(s.send_at)}, {untilLabel(s.send_at, kstDate(new Date()))}</p>
      <h2>{s.status === 'sending' ? '지금 보내고 있어요' : due ? '곧 나가요. 1분 안에 보내요' : me ? '이 시각에 내 카카오톡으로 와요' : test ? '이 시각에 시험 발송해요' : '이 시각에 저절로 나가요'}</h2>
      <p>{me ? '나와의 채팅에서 확인하세요. 손님에게는 가지 않아요' : test ? '시험이라 손님에게는 가지 않아요' : '채널 친구 전체에게 보내요. 앱을 꺼도 나가요'}</p>
      {s.status === 'scheduled' && <div className="actions"><button type="button" className="btn light" disabled={busy} onClick={cancel}>예약 취소</button></div>}
    </section>
  );
}

function Ready({ m, data, connected, kakao, again }: { m: Message; data: AppData; connected: string | null; kakao: 'on' | 'off' | null; again: boolean }) {
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'later' | 'now' | null>(null);
  const run = async (mode: Mode, at: string | null, done: string) => {
    setBusy(true);
    const e = await schedule(m, mode, at, data.store.name);
    setBusy(false); setAsk(null);
    toast(e ?? done);
  };
  const price = cost(parseNumber(data.store.unitPrice), m.people ?? null);
  const noCoupon = !m.coupon && <p className="note">쿠폰을 넣으면 손님이 쓴 쿠폰과 매출까지 볼 수 있어요. <Link className="link" href={`/messages/write?id=${m.id}`}>쿠폰 넣기</Link></p>;
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${m.title}\n\n${m.body}`); toast('문구를 복사했어요'); } catch { toast('복사하지 못했어요. 글을 길게 눌러 복사해 주세요'); }
  };
  return (
    <>
      {connected && (
        <section className={again ? 'panel' : 'box'}>
          <h2>자동으로 보내기</h2>
          <p>{when(m.sendAt!)}에 채널 친구 전체에게 저절로 나가요. 앱을 꺼도 괜찮아요.</p>
          {ask ? (
            <div className="confirm-box" role="alertdialog" aria-label="보내기 확인">
              <b>{ask === 'now' ? '지금 바로 보낼까요?' : '이대로 예약할까요?'}</b>
              <p>실제 손님에게 가고, 나간 뒤에는 되돌릴 수 없어요. {m.people ? `${num(m.people)}명, ` : ''}{price === null ? '예상 비용은 계산할 수 없어요.' : `예상 비용 ${won(price)}.`}</p>
              <div className="actions">
                <button type="button" className="btn" disabled={busy} onClick={() => run('real', ask === 'now' ? null : m.sendAt, ask === 'now' ? '보내기 시작했어요' : '예약했어요')}>{ask === 'now' ? '네, 지금 보내요' : '네, 예약해요'}</button>
                <button type="button" className="btn light" disabled={busy} onClick={() => setAsk(null)}>아니요</button>
              </div>
            </div>
          ) : <div className="actions gap"><button type="button" className="btn" onClick={() => setAsk('later')}>자동 발송 예약</button><button type="button" className="btn light" onClick={() => setAsk('now')}>지금 보내기</button></div>}
        </section>
      )}
      {kakao ? (
        <section className={connected || again ? 'panel' : 'box'}>
          <h2>내 카카오톡으로 {again ? '다시 ' : ''}받아 보기</h2>
          <p>실제 카카오톡 &apos;나와의 채팅&apos;으로 와요. 손님에게는 가지 않고 무료예요.{m.coupon && ' 받은 쿠폰을 쓰고 성과에 남는 것까지 해 볼 수 있어요.'}</p>
          {noCoupon}
          {kakao === 'on' ? (
            <div className="actions gap">
              <button type="button" className={connected || again ? 'btn light' : 'btn'} disabled={busy} onClick={() => run('me', null, '내 카카오톡으로 보내고 있어요')}>지금 받기</button>
              <button type="button" className="btn light" disabled={busy} onClick={() => run('me', m.sendAt, '예약했어요. 그 시각에 카카오톡으로 와요')}>예약 시각에 받기</button>
            </div>
          ) : (
            <div className="actions gap">
              <a className={connected || again ? 'btn light' : 'btn'} href={`/api/kakao?talk=1&back=${encodeURIComponent(`/messages/send?id=${m.id}`)}`}>카카오 로그인</a>
              <button type="button" className="btn text go" disabled={busy} onClick={() => run('test', null, '시험으로 보냈어요')}>로그인 없이 시험하기</button>
            </div>
          )}
        </section>
      ) : (
        <section className={connected || again ? 'panel' : 'box'}>
          <h2>{again ? '다시 시험하기' : '시험으로 보내기'}</h2>
          <p>손님에게는 가지 않고 돈도 들지 않아요. {m.coupon ? '손님 화면을 열어 쿠폰을 받고, 쓰고, 성과에 남는 것까지 해 볼 수 있어요.' : '보낸 뒤 손님이 볼 화면을 열어 볼 수 있어요.'}</p>
          {noCoupon}
          <div className="actions gap">
            <button type="button" className={connected || again ? 'btn light' : 'btn'} disabled={busy} onClick={() => run('test', null, '시험으로 보냈어요')}>지금 시험하기</button>
            <button type="button" className="btn light" disabled={busy} onClick={() => run('test', m.sendAt, '시험 예약을 했어요')}>예약 시각에 시험하기</button>
          </div>
        </section>
      )}
      {!connected && (
        <section className="panel">
          <h2>실제 손님에게 자동으로 보내기</h2>
          <p>{when(m.sendAt!)}에 채널 친구 전체에게 저절로 나가요. 카카오가 정한 발송 업체를 한 번 연결해야 하고, 건당 요금은 업체에 내요.</p>
          <div className="actions gap"><Link className="btn light" href="/my#connect">발송 연결하기</Link></div>
        </section>
      )}
      <details className="manual">
        <summary>카카오 화면에서 직접 보낼래요</summary>
        <p>문구를 복사해 카카오톡 채널 관리자센터에 붙여 넣으세요. 광고라면 &apos;광고성 메시지&apos;를 골라야 해요.</p>
        <div className="actions"><button type="button" className="btn light" onClick={copy}>문구 복사</button><a className="btn light" href="https://center-pf.kakao.com/" target="_blank" rel="noreferrer">관리자센터 열기</a>
          <button type="button" className="btn text go" onClick={() => { markSent(m.id, new Date().toISOString()); toast('보냈다고 표시했어요'); }}>보냈다고 표시하기</button></div>
      </details>
    </>
  );
}

/** 보낸 뒤 할 일. 쿠폰을 받고 쓰고 성과에 남을 때까지 차례로 이어 준다. */
function Journey({ s }: { s: Send }) {
  const test = s.mode === 'test';
  const step = !s.coupon || s.taken === 0 ? 1 : s.used === 0 ? 2 : 3;
  const url = `/c/${s.code}`;
  const share = async () => {
    const full = `${location.origin}${url}`;
    if (navigator.share) { try { await navigator.share({ title: s.title, url: full }); } catch { /* 공유를 닫음 */ } return; }
    try { await navigator.clipboard.writeText(full); toast('주소를 복사했어요. 카카오톡에 붙여 넣으세요'); } catch { toast('복사하지 못했어요. 손님 화면을 열어 주소를 복사해 주세요'); }
  };
  const cls = (n: number) => (n === step ? 'now' : n < step ? 'done' : undefined);
  const open = <div className="actions gap"><a className={step === 1 ? 'btn' : 'btn light'} href={url} target="_blank" rel="noreferrer">손님 화면 열기</a><button type="button" className="btn light" onClick={share}>카톡으로 공유</button></div>;
  return (
    <section aria-label="보낸 뒤 진행" aria-live="polite">
      <ol className="flow">
        <li className="done"><p className="slot">{when(s.finished_at ?? s.send_at)}</p><b>{s.mode === 'me' ? '내 카카오톡으로 보냈어요' : test ? '시험으로 보냈어요' : '손님에게 보냈어요'}</b></li>
        <li className={cls(1)}><p className="slot">{s.coupon ? `쿠폰 받은 손님 ${num(s.taken)}명` : '손님 화면'}</p>
          {step === 1 ? <div className="box"><h2>{s.coupon ? '손님이 되어 쿠폰을 받아 보세요' : '손님이 볼 화면이에요'}</h2><p>{s.coupon ? s.mode === 'me' ? "카카오톡 '나와의 채팅'에서 온 메시지의 '쿠폰 받기'를 눌러 보세요." : "손님 화면에서 '쿠폰 받기'를 누르면 번호가 나와요." : '이 메시지에는 쿠폰이 없어요.'}</p>{open}</div>
            : <><b>손님이 쿠폰을 받았어요</b>{open}</>}</li>
        {s.coupon && <>
          <li className={cls(2)}><p className="slot">쓴 쿠폰 {num(s.used)}장</p>
            {step === 2 ? <div className="box"><h2>손님의 쿠폰 번호를 넣어 주세요</h2><p>번호와 받은 돈을 적으면 쿠폰이 처리돼요.</p><div className="actions"><Link className="btn" href="/results/coupon">쿠폰 쓰기</Link></div></div>
              : <b>가게에서 쿠폰 쓰기</b>}</li>
          <li className={cls(3)}><p className="slot">{step === 3 ? '끝까지 됐어요' : '마지막'}</p>
            {step === 3 ? <div className="box"><h2>쿠폰으로 생긴 매출 {won(s.sales)}</h2><p>성과에 저절로 기록됐어요.</p><div className="actions"><Link className="btn" href="/results">성과 보기</Link><Link className="btn light" href="/results/coupon">쿠폰 더 쓰기</Link></div></div>
              : <b>성과에 저절로 기록</b>}</li>
        </>}
      </ol>
    </section>
  );
}

const ERRORS: Record<string, string> = { LATE: '정한 시각에 보내지 못해 멈췄어요. 늦게 보내지는 않았어요', NO_ANSWER: '보낸 뒤 답을 받지 못했어요', KAKAO_LOGIN: '카카오 연결이 풀렸어요. 마이에서 다시 로그인해 주세요', KAKAO_DOWN: '카카오가 답하지 않았어요. 잠시 뒤에 다시 해 주세요' };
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
            {s.status === 'sent' && s.mode !== 'real' && <small>쿠폰 받음 {num(s.taken)}명, 씀 {num(s.used)}장</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SendBadge({ s }: { s: Send }) {
  const test = s.mode === 'test' ? '시험 ' : s.mode === 'me' ? '내 카톡 ' : '';
  switch (s.status) {
    case 'scheduled': return <Badge tone="warn">{test || '자동 '}발송 예약됨</Badge>;
    case 'sending': return <Badge tone="warn">보내는 중</Badge>;
    case 'sent': return <Badge tone="ok">{s.mode === 'me' ? '내 카톡으로 보냄' : test ? '시험으로 보냄' : '보냄'}</Badge>;
    case 'failed': return <Badge tone="bad">{test}발송 실패</Badge>;
    case 'unknown': return <Badge tone="bad" unknown>나갔는지 모름</Badge>;
    default: return <Badge tone="plain">{test}예약 취소함</Badge>;
  }
}
