'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { consentStatus, kstDate, sentWithin, summarize } from '@/lib/core';
import { num, won } from '@/lib/format';
import { MANY } from '@/lib/many';
import { fillTrial, useSends } from '@/lib/sends';
import { fillMany, useAppData } from '@/lib/store';
import { toast } from './toast';
import { PageHead } from './ui';

export function FillButton({ light }: { light?: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { store } = useAppData()!;
  const run = async () => {
    setBusy(true);
    const ok = fillMany();
    const fail = await fillTrial(store.name);
    setBusy(false);
    toast(!ok ? '이 브라우저에서는 저장할 수 없어요' : fail ? `메시지는 채웠지만 시험 쿠폰은 만들지 못했어요. ${fail}` : '시험 데이터를 가득 채웠어요');
    router.push('/guide');
  };
  return <button type="button" className={light ? 'btn light' : 'btn'} disabled={busy} onClick={run}>{busy ? '채우는 중이에요' : '시험 데이터 채우기'}</button>;
}

/** 앱이 어떻게 움직이는지 순서대로. 단계마다 실제로 채워진 예시로 간다. */
export function Guide() {
  const { messages, consents } = useAppData()!;
  const { sends } = useSends();
  const today = kstDate(new Date());
  const full = messages.some((m) => m.id.startsWith(MANY));
  const count = (f: (m: (typeof messages)[number]) => boolean) => num(messages.filter(f).length);
  const bad = messages.find((m) => m.id === `${MANY}n-11`) ?? messages.find((m) => m.state === 'needs_check');
  const booked = messages.find((m) => sends.some((s) => s.message_id === m.id && s.status === 'scheduled'));
  const ready = booked ?? messages.find((m) => m.state === 'ready');
  const trial = sends.find((s) => s.status === 'sent' && s.coupon && messages.some((m) => m.id === s.message_id));
  const people = consents.reduce((n, c) => n + c.count, 0);
  const sum = summarize(sentWithin(messages, today, null));

  const steps: { who: string; title: string; text: string; now: string; href?: string; go?: string; out?: boolean }[] = [
    { who: '가게가', title: '광고를 받겠다는 손님을 적어 둬요', text: '언제 어디서 동의를 받았는지 묶어서 적어요. 2년이 다가오면 다시 확인하라고 알려 줘요.', now: `지금 ${num(consents.length)}묶음, ${num(people)}명. 확인할 것 ${num(consents.filter((c) => consentStatus(c, today) !== 'ok').length)}묶음`, href: '/consent', go: '동의 기록 보기' },
    { who: '가게가', title: '보낼 메시지를 써요', text: '제목과 내용, 쿠폰 혜택, 보낼 날짜를 정해요. 예시 문구를 골라 고쳐 써도 돼요.', now: `지금 쓰는 중 ${count((m) => m.state === 'draft' || m.state === 'needs_check')}개, 준비된 것 ${count((m) => m.state === 'ready')}개`, href: '/messages', go: '메시지 보기' },
    { who: '앱이', title: '보내기 전에 잘못된 곳을 찾아요', text: '빈칸, 밤늦은 시각, 광고 표시, 손님 동의를 살펴봐요. 다 고쳐야 보낼 수 있어요.', now: bad ? `예: ${bad.name}` : '지금은 고칠 메시지가 없어요', href: bad && `/messages/check?id=${bad.id}`, go: '잘못된 예시 고쳐 보기' },
    { who: '앱이', title: '정한 시각에 카카오톡으로 보내요', text: '예약해 두면 앱을 꺼도 나가요. 지금은 내 카카오톡과 시험으로 보낼 수 있고, 손님에게 보내려면 발송 업체 연결이 필요해요.', now: ready ? `예: ${ready.name}${booked ? ' (시험 예약됨)' : ''}` : '지금은 보낼 메시지가 없어요', href: ready && `/messages/send?id=${ready.id}`, go: booked ? '예약된 메시지 보기' : '보내기 화면 보기' },
    { who: '손님이', title: '메시지를 눌러 쿠폰을 받아요', text: '손님마다 번호가 달라요. 이름과 전화번호는 받지 않아요.', now: trial ? `시험 손님 ${num(sends.reduce((n, s) => n + s.taken, 0))}명이 쿠폰을 받았어요` : '아직 보낸 쿠폰이 없어요', href: trial && `/c/${trial.code}`, go: '손님 화면 보기', out: true },
    { who: '가게가', title: '손님이 보여 준 쿠폰 번호를 넣어요', text: '번호와 받은 돈을 적으면 그 쿠폰은 다시 쓸 수 없게 돼요.', now: trial ? `시험 쿠폰 ${num(sends.reduce((n, s) => n + s.used, 0))}장을 썼어요. 남은 번호로 직접 해 보세요` : '시험 번호가 있으면 직접 해 볼 수 있어요', href: '/results/coupon', go: '쿠폰 써 보기' },
    { who: '앱이', title: '어떤 메시지가 매출을 냈는지 보여 줘요', text: '메시지마다 쓴 쿠폰과 매출을 견줘 보고, 잘된 것을 복사해 다시 보내요.', now: `지금까지 보낸 메시지 ${count((m) => m.state === 'sent')}개, 쿠폰 매출 ${won(sum.sales)}`, href: '/results', go: '성과 보기' },
  ];
  return (
    <>
      <PageHead title="소식 메시지는 이렇게 움직여요">가게가 카카오톡으로 소식을 보내고, 손님이 와서 쓰면 매출로 기록해요. 업주에게 주문받는 쿠폰은 ‘쿠폰 행사’에서 만들어요.</PageHead>
      {!full && (
        <section className="box account">
          <h2>데이터를 채우고 보면 더 쉬워요</h2>
          <p>1년 동안 운영한 가게처럼 메시지, 동의 기록, 쿠폰을 넣어 드려요. 모두 지어낸 값이고 내 기록은 그대로 있어요.</p>
          <div className="actions"><FillButton /></div>
        </section>
      )}
      <ol className="flow guide">
        {steps.map((s, i) => (
          <li key={s.title} className="done">
            <p className="slot">{i + 1}. {s.who}</p>
            <b>{s.title}</b>
            <p>{s.text}</p>
            <p className="note">{s.now}</p>
            {s.href && (s.out ? <a className="btn light" href={s.href} target="_blank" rel="noreferrer">{s.go}</a> : <Link className="btn light" href={s.href}>{s.go}</Link>)}
          </li>
        ))}
      </ol>
      <p className="footnote">6번에서 7번까지 가면 한 바퀴가 끝나요. 시험으로 쓴 쿠폰은 성과 화면의 &apos;시험 결과&apos;에 따로 모여요.</p>
    </>
  );
}
