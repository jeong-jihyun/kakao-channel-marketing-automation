import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Messages } from '@/components/messages';

export const metadata: Metadata = { title: '메시지' };
export default function Page() { return <Suspense><Messages /></Suspense>; }
