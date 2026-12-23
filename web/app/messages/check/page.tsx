import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Check } from '@/components/check';

export const metadata: Metadata = { title: '보내기 전 점검' };
export default function Page() { return <Suspense><Check /></Suspense>; }
