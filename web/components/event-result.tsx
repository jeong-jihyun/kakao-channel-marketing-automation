'use client';
import { num, percent, won } from '@/lib/format';
import { days, PRICE, SRC, title, type EventData } from '@/lib/event';

/** 우리와 업주가 똑같이 보는 결과와 정산서 */
export function Result({ e }: { e: EventData }) {
  const opened = e.n.opened + Object.values(e.opens).reduce((a, b) => a + b, 0);
  const steps: [string, number, string][] = [['보냄', e.n.sent, '명'], ['열어 봄', opened, '번'], ['받음', e.n.taken, '명'], ...(e.need ? [['도장 찍음', e.n.started, '명'], ['다 모음', e.n.full, '명'], ['혜택 씀', e.n.used, '명']] as [string, number, string][] : [['가게에서 씀', e.n.used, '장']] as [string, number, string][])];
  const top = Math.max(...steps.map((s) => s[1]), 1);
  return (
    <>
      {e.demo && <p className="tip">시험 손님이 섞인 숫자예요. 실제 결과가 아니에요.</p>}
      <ol className="funnel" aria-label="유입">{steps.map(([l, n, u], i) => <li key={l}><span>{l}</span><div className="track"><i className={`f${i}`} style={{ width: `${(n / top) * 100}%` }} /></div><b>{num(n)}{u}</b></li>)}</ol>
      <p className="note">{e.need ? <>도장은 모두 {num(e.n.stamps)}개 찍었어요. {e.n.started > 0 && `한 사람이 평균 ${(e.n.stamps / e.n.started).toFixed(1)}번 왔어요. `}</> : null}받은 사람 가운데 {percent(e.n.taken ? e.n.used / e.n.taken : null)}가 {e.need ? '다 모아서 썼어요.' : '가게에서 썼어요.'} ‘열어 봄’은 같은 사람이 여러 번 열면 여러 번 세요.</p>
      {e.by.length > 0 && <section className="block"><h2>어디서 왔나요?</h2><table className="tbl"><thead><tr><th>온 곳</th><th>받음</th><th>씀</th></tr></thead><tbody>{e.by.map((b) => <tr key={b.src}><td>{SRC[b.src] ?? b.src}</td><td>{num(b.taken)}</td><td>{num(b.used)}</td></tr>)}</tbody></table></section>}
      <dl className="sheet block"><div><dt>{e.need ? '혜택을 쓸 때 받은 돈' : '쿠폰 손님에게 받은 돈'}</dt><dd>{won(e.n.sales)}</dd></div><div><dt>깎아 주거나 드린 것</dt><dd>{e.kind === 'gift' ? `${e.gift}, ${num(e.n.used)}번` : won(e.n.off)}</dd></div></dl>
      <section className="block statement"><h2>정산서</h2>
        <dl className="sheet"><div><dt>가게</dt><dd>{e.shop}</dd></div><div><dt>행사</dt><dd>{title(e)}, {num(e.qty)}장</dd></div><div><dt>기간</dt><dd>{days(e)}</dd></div>
          <div><dt>계산</dt><dd>{e.fee === 'event' ? '행사 한 건' : `${num(e.qty)}장 × ${PRICE.each}원`}</dd></div><div className="total"><dt>낼 돈</dt><dd>{won(e.feeAmount)}</dd></div><div><dt>입금</dt><dd>{e.paidAt ? '확인했어요' : '아직이에요'}</dd></div></dl>
        <p className="note">부가세는 넣지 않은 금액이에요. 실제 카톡 발송 요금은 발송 업체에 따로 내요.</p>
      </section>
    </>
  );
}
