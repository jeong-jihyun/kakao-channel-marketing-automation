import type { Metadata, Viewport } from 'next';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import { Shell } from '@/components/shell';

export const metadata: Metadata = {
  title: { default: '단골톡', template: '%s | 단골톡' },
  description: '동네 가게의 카카오톡 채널 메시지를 쓰고, 보내기 전에 점검하고, 결과를 적어 두는 도구',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFDF7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body><Shell>{children}</Shell></body></html>;
}
