import type { Metadata } from 'next';
import { Results } from '@/components/results';

export const metadata: Metadata = { title: '성과' };
export default function Page() { return <Results />; }
