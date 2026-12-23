import type { Metadata } from 'next';
import { Consent } from '@/components/consent';

export const metadata: Metadata = { title: '동의·대상' };
export default function Page() { return <Consent />; }
