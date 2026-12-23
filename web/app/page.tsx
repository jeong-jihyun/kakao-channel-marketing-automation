'use client';
import Link from 'next/link';
import { ChevronRight, MessageSquarePlus, TicketCheck, UserCheck } from 'lucide-react';
import { consentDeadline, consentStatus, kstDate, nextMessage, sentWithin, summarize } from '@/lib/core';
import { count, dateLabel, dayLabel, percent, timeLabel, untilLabel, won } from '@/lib/format';
import { activeSend, useSends } from '@/lib/sends';
import { useAppData } from '@/lib/store';
import { SendBadge } from '@/components/send';
import { ConsentBadge, StateBadge, later } from '@/components/ui';

export default function Home() {
  const data = useAppData()!;
  const sends = useSends();
  const now = new Date();
  const today = kstDate(now);
  const next = nextMessage(data.messages, now);
  const booked = next && activeSend(sends, next.id);
  const sum = summarize(sentWithin(data.messages, today, 30));
  const checks = data.messages.filter((m) => m.state === 'needs_check');
  const consents = data.consents.map((b) => ({ b, s: consentStatus(b, today) })).filter((x) => x.s !== 'ok');
  const profileMissing = !data.store.sender || !data.store.phone;
  const todo = checks.length + consents.length + (profileMissing ? 1 : 0);

  return (
    <>
      <h1 className="hello">{data.store.name ? `${data.store.name} 사장님, ` : '사장님, '}{todo ? <>확인할 일이 {todo}개 있어요</> : '확인할 일이 없어요'}</h1>
      <div className="cols">
        <div className="stack">
          <section className="board" aria-label="다음에 보낼 메시지">
            <div className="board-face">
              {next ? (
                <>
                  <p className="board-when">{dayLabel(next.sendAt!)} {timeLabel(next.sendAt!)}<span>{untilLabel(next.sendAt!, today)}</span></p>
                  <h2>{next.title}</h2>
                  <p className="board-to">{booked ? (booked.mode === 'real' ? '이 시각에 저절로 나가요' : '이 시각에 시험 발송해요') : next.state === 'ready' ? '예약하면 이 시각에 저절로 나가요' : '점검을 마치면 예약할 수 있어요'}</p>
                  <div className="board-foot">{booked ? <SendBadge s={booked} /> : <StateBadge state={next.state} />}<Link href={`/messages/${booked || next.state === 'ready' ? 'send' : 'check'}?id=${next.id}`} className="btn yellow">{booked ? '예약 보기' : next.state === 'ready' ? '자동 발송 예약' : '점검하기'}</Link></div>
                </>
              ) : (
                <>
                  <h2>보낼 날을 정한 메시지가 없어요</h2>
                  <p className="board-to">첫 메시지를 쓰고 날짜를 정하면 여기에 걸려요.</p>
                  <div className="board-foot"><Link href="/messages/write" className="btn yellow">메시지 쓰기</Link></div>
                </>
              )}
            </div>
            <div className="board-legs" aria-hidden><i /><i /></div>
          </section>

          <section>
            <h2>바로 하기</h2>
            <div className="quick">
              <Link href="/messages/write"><MessageSquarePlus aria-hidden />메시지 쓰기</Link>
              <button type="button" onClick={later('쿠폰 기록', 5)}><TicketCheck aria-hidden />쿠폰 기록</button>
              <Link href="/consent"><UserCheck aria-hidden />동의 확인</Link>
            </div>
          </section>
        </div>

        <div className="stack">
          <section>
            <h2>먼저 확인해 주세요</h2>
            {todo === 0 ? <p className="quiet">지금은 확인할 일이 없어요.</p> : (
              <ul className="rows">
                {checks.map((m) => (
                  <li key={m.id}><Link href={`/messages/check?id=${m.id}`}>
                    <div><StateBadge state={m.state} /><b>{m.name}</b><small>남은 것: {m.missing.join(', ')}</small></div><ChevronRight aria-hidden />
                  </Link></li>
                ))}
                {consents.map(({ b, s }) => (
                  <li key={b.id}><Link href="/consent">
                    <div><ConsentBadge status={s} /><b>{b.label}</b><small>{s === 'unknown' ? '언제 동의했는지 기록이 없어요' : `${dateLabel(consentDeadline(b)!)}까지 다시 확인`}</small></div><ChevronRight aria-hidden />
                  </Link></li>
                ))}
                {profileMissing && (
                  <li><Link href="/my"><div><b>보내는 사람 정보 적기</b><small>광고 메시지에 넣을 이름과 연락처예요</small></div><ChevronRight aria-hidden /></Link></li>
                )}
              </ul>
            )}
          </section>

          <section>
            <div className="h-row"><h2>최근 30일 성과</h2><Link href="/results">자세히</Link></div>
            <dl className="figures">
              <div className="wide"><dt>쿠폰으로 생긴 매출</dt><dd>{won(sum.sales)}</dd></div>
              <div><dt>쓴 쿠폰</dt><dd>{count(sum.coupons, '장')}</dd></div>
              <div><dt>사용률</dt><dd>{percent(sum.rate)}</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
