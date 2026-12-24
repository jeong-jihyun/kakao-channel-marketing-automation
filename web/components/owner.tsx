'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { benefit, SITE, type EventData } from '@/lib/event';
import { copy, post } from '@/lib/events';
import { num, won } from '@/lib/format';
import { Summary } from './event';
import { Result } from './event-result';
import { toast } from './toast';

/** 업주가 로그인 없이 보는 화면: 처음에는 승인, 그 뒤에는 결과 */
export function Owner({ k, e }: { k: string; e: EventData }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const approve = async () => { setBusy(true); setError(''); const r = await post('/api/owner', { key: k, rev: e.rev }); if (!r.ok) setError(r.message); router.refresh(); setBusy(false); };
  const pic = <figure className="ticket-card">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/art/${e.code}?v=${e.rev}`} alt={`${e.shop} ${benefit(e)} 쿠폰 그림`} width={720} height={720} /></figure>;
  if (!e.art) return <div className="empty"><b>쿠폰을 만들고 있어요</b><p>디자인이 끝나면 이 주소에서 확인할 수 있어요.</p></div>;
  if (!e.approvedAt) return (
    <><div className="step-head"><span className="who">{e.shop} 사장님께</span><h1>이 쿠폰으로 만들까요?</h1><p>그림과 아래 내용이 같은지 확인해 주세요. 승인하면 바꿀 수 없어요.</p></div>
      {pic}<div className="block"><Summary e={e} /><dl className="sheet"><div><dt>요금</dt><dd>{e.fee === 'event' ? '행사 한 건당' : `한 장에 50원`}</dd></div><div className="total"><dt>내실 돈</dt><dd>{won(e.feeAmount)}</dd></div></dl><p className="note">부가세와 카톡 발송 요금은 따로예요. 할인해 드리는 금액은 가게가 부담해요.</p></div>
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="form-foot"><button type="button" className="btn" disabled={busy} onClick={approve}>{busy ? '만들고 있어요' : '이대로 승인하기'}</button></div><p className="footnote">고칠 것이 있으면 이 주소를 보내 준 사람에게 말씀해 주세요. 고친 뒤 이 주소에서 다시 볼 수 있어요.</p></>
  );
  return (
    <><div className="step-head"><span className="who">{e.shop} 사장님께</span><h1>{benefit(e)} 쿠폰 {num(e.qty)}장의 결과예요</h1><p>이 주소를 열 때마다 새 숫자로 바뀌어요.</p></div>
      <Result e={e} /><section className="block no-print"><h2>가게 계산대 주소</h2><p className="note">계산하는 휴대폰에 열어 두고 손님 쿠폰을 확인하세요.</p><div className="actions gap"><a className="btn" href={`/t/${e.till}`}>계산대 열기</a><button type="button" className="btn light" onClick={async () => toast((await copy(`${SITE}/t/${e.till}`)) ? '계산대 주소를 복사했어요' : '복사하지 못했어요')}>주소 복사</button><button type="button" className="btn light" onClick={() => window.print()}>정산서 인쇄</button></div></section></>
  );
}
