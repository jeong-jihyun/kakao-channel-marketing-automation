import type { Metadata } from 'next';
import { UseCoupon } from '@/components/use-coupon';

export const metadata: Metadata = { title: '쿠폰 쓰기' };
export default function Page() { return <UseCoupon />; }
