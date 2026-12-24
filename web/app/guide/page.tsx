import type { Metadata } from 'next';
import { Guide } from '@/components/guide';

export const metadata: Metadata = { title: '사용 순서' };
export default function Page() { return <Guide />; }
