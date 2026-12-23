import type { Metadata, Viewport } from 'next';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import { Shell } from '@/components/shell';

export const metadata: Metadata = {
  title: { default: '단골톡', template: '%s | 단골톡' },
  description: '동네 가게의 카카오톡 채널 메시지를 쓰고 예약하면 정한 시각에 자동으로 보내 주는 도구',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFDF7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body><Shell>{children}</Shell></body></html>;
}
