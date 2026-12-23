import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SendPage } from '@/components/send';

export const metadata: Metadata = { title: '보내기' };
export default function Page() { return <Suspense><SendPage /></Suspense>; }
