import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Write } from '@/components/write';

export const metadata: Metadata = { title: '메시지 쓰기' };
export default function Page() { return <Suspense><Write /></Suspense>; }
