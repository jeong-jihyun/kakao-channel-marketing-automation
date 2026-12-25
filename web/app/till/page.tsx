'use client';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useEvents } from '@/lib/events';
import { PageHead } from '@/components/ui';
export default function Page() {
  const { data, error } = useEvents();
  return (
    <><PageHead title="계산대" art="till">손님이 보여 준 쿠폰이 진짜인지 확인하고 써요.</PageHead>
      {!data ? <p className="quiet">{error || '불러오고 있어요.'}</p> : data.clients.length === 0 ? <div className="box"><h2>아직 가게가 없어요</h2><p>쿠폰을 주문하면 그 가게의 계산대가 생겨요.</p><div className="actions"><Link href="/event/new" className="btn">쿠폰 주문하기</Link></div></div>
        : <ul className="rows">{data.clients.map((c) => <li key={c.till}><Link href={`/t/${c.till}`}><div><b>{c.name}</b><small>계산대 열기</small></div><ChevronRight size={20} aria-hidden /></Link></li>)}</ul>}
      <p className="footnote">소식 메시지에 넣은 6자리 쿠폰은 <Link className="link" href="/results/coupon">여기</Link>에서 써요.</p></>
  );
}
