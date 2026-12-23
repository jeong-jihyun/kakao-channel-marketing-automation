'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { kakaoOff, refreshSends, useSends } from '@/lib/sends';
import { logout } from '@/lib/sync';
import { toast } from './toast';

const RESULT: Record<string, string> = {
  ok: '내 카카오톡을 연결했어요', login: '로그인했어요. 기록을 서버에 저장해요', denied: '카카오 로그인을 취소했어요', off: '카카오 연결을 준비하고 있어요',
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

export function Account() {
  const { login, kakao, kakaoReady } = useSends();
  const [busy, setBusy] = useState(false);
  if (!kakaoReady) return <KakaoResult />;
  const run = async (job: () => Promise<string | null>, done: string) => { setBusy(true); const fail = await job(); setBusy(false); toast(fail ?? done); };
  if (!login) return (
    <section className="box account" id="login">
      <KakaoResult />
      <h2>로그인하면 어느 기기에서든 이어 써요</h2>
      <p>지금은 이 기기에만 저장돼요. 로그인하면 이 기기의 기록도 그대로 가져가요.</p>
      <div className="actions"><a className="btn" href="/api/kakao?back=/my">카카오 로그인</a></div>
    </section>
  );
  return (
    <section className="account" id="login">
      <KakaoResult />
      <h2>카카오로 로그인했어요</h2>
      <p>기록을 서버에 저장하고 있어요. 다른 기기에서도 같은 카카오로 로그인하면 이어서 쓸 수 있어요.</p>
      <p>{kakao ? "내 카카오톡 '나와의 채팅'으로 메시지를 받아 볼 수 있어요." : "내 카카오톡으로 받아 보려면 '카카오톡 메시지 전송'에 동의해 주세요."}</p>
      <div className="actions gap">
        {kakao ? <button type="button" className="btn light" disabled={busy} onClick={() => run(kakaoOff, '카카오톡 받기를 끄고 예약을 취소했어요')}>카카오톡 받기 끄기</button>
          : <a className="btn light" href="/api/kakao?talk=1&back=/my">카카오톡으로 받기</a>}
        <button type="button" className="btn text" disabled={busy} onClick={() => run(async () => { const e = await logout(); await refreshSends(); return e; }, '로그아웃하고 이 기기의 기록을 지웠어요')}>로그아웃</button>
      </div>
    </section>
  );
}
