// 사장님 본인 카카오톡(나와의 채팅)으로 보내기. 규격: https://developers.kakao.com/docs/ko/kakaotalk-message/rest-api
import { createHmac } from 'node:crypto';
import type { SendResult } from './sendgo.ts';

type Fetch = typeof fetch;
export interface MyTalk { title: string; body: string; coupon: string | null; code: string; link?: string | null; image?: string | null }
interface Tokens { access: string; refresh: string | null; scope: string }
const SITE = 'https://dangoltalk.vercel.app';
export const TEXT_MAX = 200;

const id = () => process.env.KAKAO_CLIENT_ID ?? '';
const secret = () => process.env.KAKAO_CLIENT_SECRET ?? '';
export const kakaoReady = () => id() !== '' && secret() !== '';

/** talk 이면 '카카오톡 메시지 전송' 동의까지 받는다. */
export function loginUrl(redirect: string, state: string, talk: boolean): string {
  return `https://kauth.kakao.com/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: id(), redirect_uri: redirect, state, ...(talk ? { scope: 'profile_nickname,talk_message' } : {}) })}`;
}

class KakaoError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

async function token(f: Fetch, body: Record<string, string>): Promise<Tokens> {
  const res = await f('https://kauth.kakao.com/oauth/token', { method: 'POST', body: new URLSearchParams({ client_id: id(), client_secret: secret(), ...body }), signal: AbortSignal.timeout(10_000) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || typeof d.access_token !== 'string') throw new KakaoError(res.status, String(d.error_code ?? d.error ?? `HTTP ${res.status}`));
  return { access: d.access_token, refresh: typeof d.refresh_token === 'string' ? d.refresh_token : null, scope: d.scope ?? '' };
}
export const exchange = (code: string, redirect: string, f: Fetch = fetch) => token(f, { grant_type: 'authorization_code', code, redirect_uri: redirect });

/** 카카오 회원번호를 그대로 두지 않고, 서버 비밀로 섞은 값으로 가게 주인을 구분한다. */
export async function ownerOf(access: string, f: Fetch = fetch): Promise<string> {
  const res = await f('https://kapi.kakao.com/v1/user/access_token_info', { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(10_000) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !Number.isInteger(d.id)) throw new KakaoError(res.status, '회원번호를 받지 못했어요');
  return createHmac('sha256', secret()).update(`dangoltalk:${d.id}`).digest('hex');
}

/** 카카오 글 틀은 200자까지다. 쿠폰은 빠지지 않게 남기고 본문을 줄인다. 전체 글은 버튼을 누르면 보인다. */
export function talkText(m: Pick<MyTalk, 'title' | 'body' | 'coupon'>): string {
  const tail = m.coupon ? `\n\n쿠폰: ${m.coupon}` : '';
  const room = TEXT_MAX - m.title.length - tail.length - 2;
  const body = m.body.length > room ? `${m.body.slice(0, Math.max(0, room - 1))}…` : m.body;
  return `${m.title}\n\n${body}${tail}`;
}

export async function sendToMe(refresh: string, m: MyTalk, f: Fetch = fetch): Promise<SendResult & { refresh: string | null }> {
  const fail = (error: string, renewed: string | null = null) => ({ status: 'failed' as const, providerId: null, error, refresh: renewed });
  let t: Tokens;
  try { t = await token(f, { grant_type: 'refresh_token', refresh_token: refresh }); }
  catch (e) { return fail(e instanceof KakaoError && e.status >= 400 && e.status < 500 && e.status !== 429 ? 'KAKAO_LOGIN' : 'KAKAO_DOWN'); }
  const url = SITE + (m.link ?? `/c/${m.code}`);
  const link = { web_url: url, mobile_web_url: url };
  // 쿠폰 행사는 그림이 있는 틀로 보낸다
  const template = m.image
    ? { object_type: 'feed', content: { title: m.title, description: m.body, image_url: SITE + m.image, image_width: 720, image_height: 720, link }, buttons: [{ title: '쿠폰 받기', link }] }
    : { object_type: 'text', text: talkText(m), link, button_title: m.coupon ? '쿠폰 받기' : '자세히 보기' };
  try {
    const res = await f('https://kapi.kakao.com/v2/api/talk/memo/default/send', {
      method: 'POST', headers: { Authorization: `Bearer ${t.access}` }, signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ template_object: JSON.stringify(template) }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.result_code === 0) return { status: 'sent', providerId: null, error: null, refresh: t.refresh };
    if (res.status === 401 || d.code === -402) return fail('KAKAO_LOGIN', t.refresh);
    return fail(`카카오 오류 ${d.code ?? res.status}: ${String(d.msg ?? '').slice(0, 120)}`, t.refresh);
  } catch { return { status: 'unknown', providerId: null, error: 'NO_ANSWER', refresh: t.refresh }; }
}
