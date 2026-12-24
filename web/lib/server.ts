// 서버에서만 쓴다. DB 표에는 직접 손대지 못하고 dangoltalk_* 함수로만 드나든다.
import { cookies } from 'next/headers';

const URL_ = process.env.SUPABASE_URL || 'https://vvnbwfkmjaxgwjfrrbvk.supabase.co';
// 공개해도 되는 키(publishable). 비밀 키가 아니다.
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_euxWhCbSijGQmKVjqc5imQ_sxpbcxJ_';
const COOKIE = 'dt_shop';

export class RpcError extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1/rpc/dangoltalk_${name}`, {
    method: 'POST', cache: 'no-store', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) { const code = /^[A-Z_]+$/.test(data?.message ?? '') ? data.message : 'SERVER'; if (code === 'SERVER') console.error('rpc', name, res.status, text.slice(0, 300)); throw new RpcError(code); }
  return data as T;
}

const MESSAGES: Record<string, [number, string]> = {
  NOT_CONNECTED: [409, '발송 연결이 아직 없어요. 마이 화면에서 연결해 주세요'],
  CONFLICT: [409, '다른 기기에서 먼저 저장했어요'],
  TOO_BIG: [413, '기록이 너무 많아 저장하지 못했어요'],
  NO_KAKAO: [409, '내 카카오톡을 먼저 연결해 주세요'],
  CLOSED_TIME: [409, '카카오 광고는 아침 8시부터 저녁 8시 50분까지만 보낼 수 있어요'],
  PAST_TIME: [409, '이미 지난 시각이에요. 보낼 시각을 다시 골라 주세요'],
  TOO_FAR: [409, '1년 안의 날짜로 골라 주세요'],
  TOO_MANY: [429, '오늘 예약할 수 있는 수를 넘었어요. 내일 다시 해 주세요'],
  ALREADY: [409, '이미 예약된 메시지예요'],
  HAS_SCHEDULED: [409, '예약된 발송이 있어요. 예약을 먼저 취소해 주세요'],
  BUSY: [429, '지금은 이용이 많아요. 잠시 뒤에 다시 해 주세요'],
  NO_COUPON: [404, '이 번호의 쿠폰이 없어요. 번호를 다시 확인해 주세요'],
  USED: [409, '이미 쓴 쿠폰이에요'],
  EXPIRED: [409, '쓸 수 있는 날이 지난 쿠폰이에요'],
  SOLD_OUT: [409, '지금은 쿠폰을 더 받을 수 없어요'],
  JUST: [409, '10분 안에 이미 찍었어요. 한 번 올 때 도장은 1개예요'],
  FULL: [409, '도장을 다 모은 쿠폰이에요. 다시 확인하면 쓸 수 있어요'],
  NOT_FULL: [409, '아직 도장을 다 모으지 않았어요'],
  NO_EVENT: [404, '행사를 찾지 못했어요'],
  BAD_ORDER: [400, '주문 내용을 다시 확인해 주세요'],
  APPROVED: [409, '이미 승인해서 바꿀 수 없어요'],
  NOT_APPROVED: [409, '먼저 승인을 받아 주세요'],
  NO_ART: [409, '쿠폰 디자인을 먼저 저장해 주세요'],
  CHANGED: [409, '보시는 사이에 내용이 바뀌었어요. 새 내용을 다시 확인해 주세요'],
  NO_PEOPLE: [409, '보낼 명단이 없어요. 명단을 먼저 올려 주세요'],
  AFTER_END: [409, '행사가 끝난 뒤의 시각이에요. 더 이른 때로 골라 주세요'],
  STARTED: [409, '이미 보내기 시작해서 취소할 수 없어요'],
  HAS_DEMO: [409, '시험 손님을 먼저 빼 주세요. 결과 화면에서 뺄 수 있어요'],
  IN_USE: [409, '실제 손님이 받은 행사라서 할 수 없어요'],
  NO_TILL: [404, '계산대 주소가 맞지 않아요'],
  LOCKED: [429, '틀린 번호가 너무 많이 들어왔어요. 10분 뒤에 다시 해 주세요'],
  EARLY: [409, '아직 쓸 수 있는 날이 아니에요'],
  BAD_PAY: [400, '결제 금액을 1원 이상 적어 주세요'],
  UNDER_MIN: [409, '이 금액으로는 쓸 수 없어요. 쿠폰 조건을 확인해 주세요'],
  NO_SHOP: [401, '가게 정보를 찾지 못했어요. 새로고침해 주세요'],
};
export const fail = (status: number, message: string, code = 'ERROR') => Response.json({ error: { code, message } }, { status });
export function failFrom(e: unknown) {
  const code = e instanceof RpcError ? e.code : 'SERVER';
  if (!(e instanceof RpcError)) console.error('api', String(e).slice(0, 200));
  const [status, message] = MESSAGES[code] ?? [502, '서버가 답하지 못했어요. 잠시 뒤에 다시 해 주세요'];
  return fail(status, message, code);
}
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}

export const readToken = async () => (await cookies()).get(COOKIE)?.value ?? null;
export const keepToken = async (token: string) => (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 });

export const dropToken = async () => (await cookies()).delete({ name: COOKIE, path: '/' });

/** 이 기기의 가게로 일을 한다. 가게가 없거나 지워졌으면 새로 만든다. */
export async function withShop<T>(job: (token: string) => Promise<T>): Promise<T> {
  const open = async () => { const t = await rpc<string>('open'); await keepToken(t); return t; };
  const had = await readToken();
  if (!had) return job(await open());
  try { return await job(had); } catch (e) { if (e instanceof RpcError && e.code === 'NO_SHOP') return job(await open()); throw e; }
}
