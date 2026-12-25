'use client';
import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { PageHead } from './ui';
import { kstDate } from '@/lib/core';
import { days, title, type EventData } from '@/lib/event';
import { useEvents } from '@/lib/events';
import { dayLabel, num, timeLabel } from '@/lib/format';

/** 지금 어디까지 왔는지와 다음에 갈 단계 */
export function stage(e: EventData, today = kstDate(new Date())): { text: string; step: string; tone: string } {
  if (!e.approvedAt) return e.art ? { text: '승인을 기다려요', step: 'approve', tone: 'warn' } : { text: '디자인할 차례예요', step: 'design', tone: 'warn' };
  if (e.to < today) return { text: '끝난 행사예요', step: 'result', tone: 'plain' };
  if (e.sendStatus === 'scheduled') return { text: `${dayLabel(e.sendAt!)} ${timeLabel(e.sendAt!)}에 나가요`, step: 'send', tone: 'ok' };
  if (e.sendStatus === 'sending') return { text: '보내는 중이에요', step: 'send', tone: 'ok' };
  if (e.sendStatus === 'failed') return { text: '보내지 못했어요', step: 'send', tone: 'bad' };
  if (e.sendStatus === 'done' || e.n.taken) return { text: e.need ? `${num(e.n.taken)}명이 모으고 ${num(e.n.used)}명이 다 썼어요` : `${num(e.n.taken)}명이 받고 ${num(e.n.used)}장을 썼어요`, step: 'result', tone: 'ok' };
  return e.n.listed ? { text: '보낼 때를 정해 주세요', step: 'send', tone: 'warn' } : { text: '명단이나 링크로 뿌릴 차례예요', step: 'people', tone: 'warn' };
}

export function Events() {
  const { data, error } = useEvents();
  if (!data) return error ? <div className="empty"><b>불러오지 못했어요</b><p>{error}</p></div> : <div className="loading" role="status"><span className="sr">불러오는 중</span><i /><i /></div>;
  return (
    <>
      <PageHead title="쿠폰 행사" art="coupon" action={data.events.length > 0 && <Link href="/event/new" className="btn"><Plus size={18} aria-hidden />새 쿠폰</Link>}>한 번 정해 두면 카카오톡으로 저절로 나가요.</PageHead>
      {data.events.length === 0 ? (
        <>
          <div className="box"><h2>첫 쿠폰을 만들어 보세요</h2><p>혜택과 장수만 정하면 번호, 바코드, 링크까지 저절로 만들어요.</p><div className="actions"><Link href="/event/new" className="btn">쿠폰 주문하기</Link></div></div>
          <ol className="how"><li><b>주문</b>업주가 혜택, 장수, 기간을 정해요</li><li><b>디자인과 승인</b>템플릿을 고르고 업주가 확인해요</li><li><b>자동 발송</b>명단을 올리면 정한 시각에 저절로 나가요</li><li><b>계산대</b>번호를 넣으면 진짜인지 알려 줘요</li><li><b>결과와 정산</b>몇 명이 왔고 얼마인지 저절로 세요</li></ol>
        </>
      ) : (
        <ul className="evs">{data.events.map((e) => { const s = stage(e); return (
          <li key={e.id}><Link href={`/event/${e.id}?step=${s.step}`}>
            {e.art ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/art/${e.code}?v=${e.rev}`} alt="" width={76} height={76} /> : <span className="noart" aria-hidden />}
            <div><small>{e.shop}</small><b>{title(e)}</b><span className={`badge ${s.tone}`}>{s.text}</span><small>{num(e.qty)}장, {days(e)}</small></div><ChevronRight size={20} aria-hidden /></Link></li>); })}</ul>
      )}
    </>
  );
}
