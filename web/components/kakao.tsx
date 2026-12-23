'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { kakaoOff, useSends } from '@/lib/sends';
import { toast } from './toast';

const RESULT: Record<string, string> = {
  ok: '내 카카오톡을 연결했어요', denied: '카카오 로그인을 취소했어요', off: '카카오 연결을 준비하고 있어요',
  scope: "'카카오톡 메시지 전송'에 동의해야 받을 수 있어요. 다시 눌러 동의해 주세요", fail: '카카오에 연결하지 못했어요. 다시 해 주세요',
};
/** 카카오 로그인에서 돌아왔을 때 결과를 한 번 알려 준다. */
export function KakaoResult() {
  const q = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const result = q.get('kakao');
  useEffect(() => {
    if (!result) return;
    toast(RESULT[result] ?? RESULT.fail);
    const rest = new URLSearchParams(q); rest.delete('kakao');
    router.replace(`${path}${rest.size ? `?${rest}` : ''}`, { scroll: false });
  }, [result, q, path, router]);
  return null;
}

export function MyKakao() {
  const { kakao, kakaoReady } = useSends();
  const [busy, setBusy] = useState(false);
  if (!kakaoReady) return <KakaoResult />;
  const off = async () => { setBusy(true); const fail = await kakaoOff(); setBusy(false); toast(fail ?? '연결을 끊고 예약을 취소했어요'); };
  return (
    <section className="panel" id="kakao">
      <KakaoResult />
      <h2>내 카카오톡</h2>
      {kakao ? <><p>연결됐어요. 손님에게 보내기 전에 내 카카오톡으로 먼저 받아 볼 수 있어요.</p><button type="button" className="btn light" disabled={busy} onClick={off}>연결 끊기</button></>
        : <><p>연결하면 메시지를 내 카카오톡 &apos;나와의 채팅&apos;으로 먼저 받아 볼 수 있어요. 무료예요.</p><a className="btn light" href="/api/kakao?back=/my">카카오 로그인</a></>}
    </section>
  );
}
