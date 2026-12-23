'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChartNoAxesColumn, House, MessageSquareText, Store, UserCheck } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { useEffect } from 'react';
import { startSync } from '@/lib/sync';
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
  const guest = path.startsWith('/c/');
  useEffect(() => (guest ? undefined : startSync()), [guest]);
  if (guest) return <main id="main" className="guest">{children}</main>; // 손님이 보는 화면에는 메뉴가 없다
  return (
    <div className="shell">
      <a className="skip" href="#main">본문으로 건너뛰기</a>
      <nav className="tabs" aria-label="주요 메뉴">
        <Link href="/" className="brand" aria-label="단골톡 첫 화면">
          <svg viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#2F4A70" /><path d="M16 8c5 0 9 3.200 9 7.300s-4 7.300-9 7.300c-.8 0-1.600-.1-2.300-.2L9.500 25v-4.100C8 19.500 7 17.500 7 15.300 7 11.200 11 8 16 8z" fill="#fff" /></svg>
          단골톡
        </Link>
        <ul>
          {TABS.map(({ href, label, Icon }) => {
            const on = href === '/' ? path === '/' : path.startsWith(href);
            return <li key={href}><Link href={href} aria-current={on ? 'page' : undefined}><Icon size={23} strokeWidth={on ? 2.1 : 1.7} aria-hidden />{label}</Link></li>;
          })}
        </ul>
      </nav>
      <main id="main">{data ? children : <Loading />}</main>
      <ToastHost />
    </div>
  );
}

function Loading() {
  return <div className="loading" role="status"><span className="sr">불러오는 중</span><i /><i /><i /></div>;
}
