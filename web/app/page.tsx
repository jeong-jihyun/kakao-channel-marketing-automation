'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { addDays, consentDeadline, consentStatus, kstDate, sentWithin, summarize } from '@/lib/core';
import { count, dateLabel, dayLabel, percent, timeLabel, untilLabel, won } from '@/lib/format';
import { lastSend, useSends, withCoupons } from '@/lib/sends';
import { useAppData } from '@/lib/store';
import type { Message } from '@/lib/types';
import { SendBadge } from '@/components/send';
import { ConsentBadge, StateBadge } from '@/components/ui';

export default function Home() {
  const data = useAppData()!;
  const sends = useSends();
  const [day, setDay] = useState<string | null>(null);
  const now = new Date();
  const today = kstDate(now);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  // 날짜가 정해진 것을 가까운 순서로, 날짜가 없거나 지난 것은 뒤에
  const waiting = data.messages.filter((m) => m.state !== 'sent');
  const dated = waiting.filter((m) => m.sendAt && new Date(m.sendAt) >= now).sort((a, b) => Date.parse(a.sendAt!) - Date.parse(b.sendAt!));
  const on = (d: string) => dated.filter((m) => kstDate(m.sendAt!) === d);
  const list = day ? on(day) : [...dated, ...waiting.filter((m) => !dated.includes(m))];

  const sum = summarize(sentWithin(withCoupons(data.messages, sends.sends), today, 30));
  const checks = data.messages.filter((m) => m.state === 'needs_check');
  const consents = data.consents.map((b) => ({ b, s: consentStatus(b, today) })).filter((x) => x.s !== 'ok');
  const profile = !data.store.sender || !data.store.phone;
  const todo = checks.length + consents.length + (profile ? 1 : 0);
  const label = (d: string) => dayLabel(`${d}T12:00:00+09:00`);

  return (
    <div className="home cols">
      <div>
        <div className="page-head">
          <div><p>{label(today)}</p><h1>보낼 메시지</h1></div>
          <Link href="/messages/write" className="btn"><Plus size={18} aria-hidden />메시지 쓰기</Link>
        </div>
        <section className="days" aria-label="날짜 고르기">
          {week.map((d) => {
            const n = on(d).length;
            return (
              <button key={d} type="button" className={d === today ? 'is-today' : undefined} aria-pressed={day === d} onClick={() => setDay(day === d ? null : d)}
                aria-label={`${label(d)}${d === today ? ', 오늘' : ''}, 보낼 메시지 ${n}개`}>
                {label(d).match(/\((.)\)/)?.[1]}<b>{Number(d.slice(8))}</b>{n > 0 && <i aria-hidden />}
              </button>
            );
          })}
        </section>
        {data.sample && !day && (
          <section className="demo" aria-label="예시 안내">
            <p><b>예시 메시지예요</b>앱이 어떻게 움직이는지 먼저 보세요.</p>
            <Link href="/guide" className="btn light">사용 순서 보기</Link>
          </section>
        )}
        {list.length === 0 ? (
          <div className="box">
            <h2>{day ? `${label(day)}은 비어 있어요` : '보낼 메시지가 없어요'}</h2>
            <p>{day ? '이 날 보낼 소식을 미리 써 두세요.' : '첫 메시지를 쓰고 날짜를 정하면 저절로 나가요.'}</p>
            <div className="actions"><Link href={`/messages/write${day ? `?date=${day}` : ''}`} className="btn">{day ? '이 날 메시지 쓰기' : '첫 메시지 쓰기'}</Link></div>
          </div>
        ) : (
          <ul className="flow" aria-label="보낼 순서">
            {list.slice(0, day ? undefined : 6).map((m, i) => <Step key={m.id} m={m} first={i === 0} today={today} future={dated.includes(m)} sends={sends} />)}
          </ul>
        )}
        {!day && list.length > 6 && <Link href="/messages" className="btn light">보낼 메시지 {list.length}개 모두 보기</Link>}
      </div>

      <aside className="stack">
        <section>
          <div className="h-row"><h2>확인할 일 {todo}</h2></div>
          {todo === 0 ? <p className="quiet">지금은 확인할 일이 없어요.</p> : (
            <ul className="rows">
              {checks.slice(0, 4).map((m) => (
                <li key={m.id}><Link href={`/messages/check?id=${m.id}`}><div><StateBadge state={m.state} /><b>{m.name}</b><small>남은 것: {m.missing.join(', ')}</small></div><ChevronRight size={20} aria-hidden /></Link></li>
              ))}
              {consents.slice(0, 3).map(({ b, s }) => (
                <li key={b.id}><Link href="/consent"><div><ConsentBadge status={s} /><b>{b.label}</b><small>{s === 'unknown' ? '언제 동의했는지 기록이 없어요' : `${dateLabel(consentDeadline(b)!)}까지 다시 확인`}</small></div><ChevronRight size={20} aria-hidden /></Link></li>
              ))}
              {checks.length > 4 && <li><Link href="/messages"><div><b>점검할 메시지 모두 보기</b><small>모두 {checks.length}개</small></div><ChevronRight size={20} aria-hidden /></Link></li>}
              {consents.length > 3 && <li><Link href="/consent"><div><b>확인할 동의 모두 보기</b><small>모두 {consents.length}묶음</small></div><ChevronRight size={20} aria-hidden /></Link></li>}
              {profile && <li><Link href="/my"><div><b>보내는 사람 정보 적기</b><small>광고 메시지에 넣을 이름과 연락처예요</small></div><ChevronRight size={20} aria-hidden /></Link></li>}
            </ul>
          )}
        </section>
        <section>
          <h2>손님이 쿠폰을 보여 줬나요?</h2>
          <p className="note">번호를 넣으면 성과에 저절로 기록돼요.</p>
          <div className="actions gap"><Link href="/results/coupon" className="btn light">쿠폰 쓰기</Link></div>
        </section>
        <section>
          <div className="h-row"><h2>최근 30일 성과</h2><Link href="/results">자세히</Link></div>
          <dl className="figures">
            <div className="wide"><dt>쿠폰으로 생긴 매출</dt><dd>{won(sum.sales)}</dd></div>
            <div><dt>쓴 쿠폰</dt><dd>{count(sum.coupons, '장')}</dd></div>
            <div><dt>사용률</dt><dd>{percent(sum.rate)}</dd></div>
          </dl>
        </section>
      </aside>
    </div>
  );
}

function Step({ m, first, today, future, sends }: { m: Message; first: boolean; today: string; future: boolean; sends: ReturnType<typeof useSends> }) {
  const s = lastSend(sends, m.id);
  const booked = s && (s.status === 'scheduled' || s.status === 'sending') ? s : null;
  const when = !m.sendAt ? '날짜를 정하지 않았어요' : `${dayLabel(m.sendAt)} ${timeLabel(m.sendAt)}, ${future ? untilLabel(m.sendAt, today) : '지난 시각'}`;
  const [href, action] = booked ? ['send', '예약 보기'] : m.state === 'ready' ? ['send', '보내러 가기'] : ['check', '점검하기'];
  const badge = s && !(s.mode !== 'real' && s.status === 'sent') ? <SendBadge s={s} /> : <StateBadge state={m.state} />;
  if (!first) return <li><p className="slot">{when}</p><Link className="more" href={`/messages/${href}?id=${m.id}`}><b>{m.title}</b>{badge}</Link></li>;
  return (
    <li className="now">
      <p className="slot">{when}</p>
      <div className="box">
        <h2>{m.title}</h2>
        <p>{booked ? (booked.mode === 'real' ? '이 시각에 저절로 나가요' : booked.mode === 'me' ? '이 시각에 내 카카오톡으로 와요' : '이 시각에 시험 발송해요') : m.state === 'ready' ? '예약하면 이 시각에 저절로 나가요' : '점검을 마치면 예약할 수 있어요'}</p>
        <div className="actions"><Link href={`/messages/${href}?id=${m.id}`} className="btn">{action}</Link></div>
      </div>
    </li>
  );
}
