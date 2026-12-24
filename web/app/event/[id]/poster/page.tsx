import { Poster } from '@/components/event';
export const metadata = { title: '매장 포스터' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <Poster id={(await params).id} />; }
