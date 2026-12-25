'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { dayLabel, timeLabel } from '@/lib/format';
import { removeMessage, useAppData } from '@/lib/store';
import type { Message } from '@/lib/types';
import { activeSend, doneSend, lastSend, useSends } from '@/lib/sends';
import { SendBadge } from './send';
import { toast } from './toast';
import { Empty, PageHead, Segment, StateBadge } from './ui';

type Filter = 'all' | 'todo' | 'ready' | 'sent';
const match: Record<Filter, (m: Message) => boolean> = {
  all: () => true,
  todo: (m) => m.state === 'draft' || m.state === 'needs_check',
  ready: (m) => m.state === 'ready',
  sent: (m) => m.state === 'sent',
};

export function Messages() {
  const { messages } = useAppData()!;
  const sends = useSends();
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(useSearchParams().get('id'));
  const n = (f: Filter) => messages.filter(match[f]).length;
  const list = messages.filter(match[filter]);
  const MessageBadge = ({ m }: { m: Message }) => { const s = m.state === 'sent' ? null : lastSend(sends, m.id); return s && !(s.mode !== 'real' && s.status === 'sent') ? <SendBadge s={s} /> : <StateBadge state={m.state} />; };
  const open = list.find((m) => m.id === openId) ?? list[0] ?? null;

  return (
    <>
      <PageHead title="소식 메시지" art="news" action={<Link href="/messages/write" className="btn"><Plus size={19} aria-hidden />메시지 쓰기</Link>}>
        쓰고 점검해서 예약하면 정한 시각에 저절로 나가요.
      </PageHead>
      <nav className="actions sub-nav" aria-label="소식 메뉴"><Link className="btn text go" href="/consent">동의 기록</Link><Link className="btn text go" href="/results">소식 성과</Link><Link className="btn text go" href="/guide">사용 순서</Link></nav>
      <Segment label="메시지 골라 보기" value={filter} onChange={setFilter}
        options={[['all', `전체 ${n('all')}`], ['todo', `쓰는 중 ${n('todo')}`], ['ready', `준비 ${n('ready')}`], ['sent', `보냄 ${n('sent')}`]]} />
      {list.length === 0 ? <Empty title="메시지가 없어요">새 메시지를 쓰면 여기에 모여요.</Empty> : (
        <div className="master">
          <ul className="rows">
            {list.map((m) => {
              const on = openId === m.id;
              return (
                <li key={m.id} data-current={open?.id === m.id}>
                  <button type="button" aria-expanded={on} onClick={() => setOpenId(on ? null : m.id)}>
                    <div><MessageBadge m={m} /><b>{m.name}</b>
                      <small>{m.sendAt ? `${dayLabel(m.sendAt)} ${timeLabel(m.sendAt)}` : '날짜를 정하지 않았어요'}, {m.target}</small></div>
                  </button>
                  {on && <div className="inline-detail"><Detail m={m} /></div>}
                </li>
              );
            })}
          </ul>
          {open && <aside className="side-detail" aria-label="메시지 내용"><Detail m={open} heading /></aside>}
        </div>
      )}
    </>
  );
}

function Detail({ m, heading }: { m: Message; heading?: boolean }) {
  const sends = useSends();
  const active = activeSend(sends, m.id);
  const done = doneSend(sends, m);
  return (
    <div className="detail">
      {heading && <h2>{m.name}</h2>}
      <div className="letter"><b>{m.title}</b><p>{m.body}</p></div>
      {m.missing.length > 0 && <p className="note bad">남은 것: {m.missing.join(', ')}</p>}
      <dl className="pairs">
        <div><dt>종류</dt><dd>{m.kind === 'ad' ? '광고 메시지' : '안내 메시지'}</dd></div>
        <div><dt>받을 사람</dt><dd>{m.target}</dd></div>
        {m.coupon && <div><dt>쿠폰</dt><dd>{m.coupon}</dd></div>}
      </dl>
      <div className="actions">
        {active ? <Link className="btn" href={`/messages/send?id=${m.id}`}>예약 보기</Link>
          : m.state === 'ready' ? <Link className="btn" href={`/messages/send?id=${m.id}`}>보내기</Link>
          : m.state === 'sent' ? done && <Link className="btn" href={`/messages/send?id=${m.id}`}>보낸 결과 보기</Link>
          : <Link className="btn" href={`/messages/check?id=${m.id}`}>점검하기</Link>}
        {m.state !== 'sent' && !active && <Link className="btn light" href={`/messages/write?id=${m.id}`}>고치기</Link>}
        <Link className="btn light" href={`/messages/write?copy=${m.id}`}>복사해서 새로 쓰기</Link>
        {!active && <button type="button" className="btn text" onClick={() => { const undo = removeMessage(m.id); toast('메시지를 지웠어요', { label: '되돌리기', run: undo }); }}>지우기</button>}
      </div>
    </div>
  );
}
