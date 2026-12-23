import type { Metadata } from 'next';
import { My } from '@/components/my';

export const metadata: Metadata = { title: '마이' };
export default function Page() { return <My />; }
