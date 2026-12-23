'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChartNoAxesColumn, House, MessageSquareText, Store, UserCheck } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { ToastHost } from './toast';

const TABS = [
  { href: '/', label: '홈', Icon: House },
  { href: '/messages', label: '메시지', Icon: MessageSquareText },
  { href: '/consent', label: '동의·대상', Icon: UserCheck },
  { href: '/results', label: '성과', Icon: ChartNoAxesColumn },
  { href: '/my', label: '마이', Icon: Store },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const data = useAppData();
  return (
    <div className="shell">
      <a className="skip" href="#main">본문으로 건너뛰기</a>
      <header className="top">
        <Link href="/" className="brand" aria-label="단골톡 홈">
          <span className="mark" aria-hidden><i /><i /><i /><i /></span>
          <span className="brand-name">단골톡</span>
        </Link>
        {data?.sample && <Link href="/my#sample" className="sample-chip">예시 데이터 보는 중</Link>}
      </header>
      <nav className="tabs" aria-label="주요 메뉴">
        {TABS.map(({ href, label, Icon }) => {
          const on = href === '/' ? path === '/' : path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={on ? 'page' : undefined}>
              <span className="tab-icon"><Icon size={22} strokeWidth={on ? 2.4 : 1.9} aria-hidden /></span>
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
      <main id="main">{data ? children : <Loading />}</main>
      <ToastHost />
    </div>
  );
}

function Loading() {
  return <div className="loading" role="status"><span className="sr">불러오는 중</span><i /><i /><i /></div>;
}
