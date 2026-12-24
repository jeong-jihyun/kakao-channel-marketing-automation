import { Suspense } from 'react';
import { EventScreen } from '@/components/event';
export const metadata = { title: '쿠폰 주문' };
export default function Page() { return <Suspense><EventScreen id={null} /></Suspense>; }
