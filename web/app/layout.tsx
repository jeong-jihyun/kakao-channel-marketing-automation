import type { Metadata, Viewport } from 'next';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import { Shell } from '@/components/shell';

export const metadata: Metadata = {
  metadataBase: new URL('https://dangoltalk.vercel.app'),
  title: { default: '단골톡', template: '%s | 단골톡' },
  description: '한 번 정해 두면 카카오톡으로 쿠폰이 저절로 나가고, 계산대 확인과 정산까지 되는 가게 쿠폰 프로그램',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFFFF' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body><Shell>{children}</Shell></body></html>;
}
