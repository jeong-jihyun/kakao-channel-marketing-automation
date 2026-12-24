import { Suspense } from 'react';
import { EventScreen } from '@/components/event';
export const metadata = { title: '쿠폰 행사' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <Suspense><EventScreen id={id} /></Suspense>; }
