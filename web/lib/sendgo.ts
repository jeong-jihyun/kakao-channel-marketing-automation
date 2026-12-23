// 샌드고(카카오 공식 딜러) v2 API. 규격은 @sendgo/node 1.6.0 소스에서 확인했다.
// 채널 친구 전체에게 보내므로(targeting F) 손님 전화번호가 필요 없다.
export interface SendgoKeys { accessKey: string; secretKey: string; senderKey: string }
export interface Outgoing { id: string; kind: 'ad' | 'info'; title: string; body: string; code?: string | null }
export type SendResult = { status: 'sent' | 'failed' | 'unknown'; providerId: string | null; error: string | null };

const BASE = 'https://api.sendgo.io/api/v2';
type Json = Record<string, unknown>;
type Fetch = typeof fetch;

export class SendgoError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

async function call(f: Fetch, path: string, auth: string, body?: Json): Promise<Json> {
  const res = await f(BASE + path, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) });
  const data = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) throw new SendgoError(res.status, [data.code, data.message].filter(Boolean).join(' ') || `HTTP ${res.status}`);
  return data;
}

export async function getToken(k: SendgoKeys, f: Fetch = fetch): Promise<string> {
  const d = await call(f, '/token', `Basic ${Buffer.from(`${k.accessKey}:${k.secretKey}`).toString('base64')}`);
  const t = (d.data as Json | undefined)?.token;
  if (typeof t !== 'string') throw new SendgoError(502, '토큰이 응답에 없어요');
  return t;
}

export const contentOf = (m: Pick<Outgoing, 'title' | 'body' | 'code'>) => `${m.title}\n\n${m.body}${m.code ? `\n\n쿠폰 받기: https://dangoltalk.vercel.app/c/${m.code}` : ''}`;

/** 발송 요청을 보내기 전에 난 오류는 '실패', 보낸 뒤 답을 못 받으면 '모름'. 모르는 것은 다시 보내지 않는다. */
export async function broadcast(k: SendgoKeys, m: Outgoing, f: Fetch = fetch): Promise<SendResult> {
  const failed = (e: unknown): SendResult => ({ status: 'failed', providerId: null, error: String((e as Error).message ?? e).slice(0, 200) });
  let auth: string, uuid: string;
  try {
    auth = `Bearer ${await getToken(k, f)}`;
    const made = await call(f, '/brand-templates', auth, { kakaoSenderKey: k.senderKey, templateName: `단골톡 ${m.id.slice(0, 8)}`, templateType: 'FT', templateContent: contentOf(m) });
    const t = ((made.data as Json | undefined)?.template ?? {}) as Json;
    const found = t.uuid ?? t.friendTemplateUuid ?? t.templateUuid ?? t.id;
    if (typeof found !== 'string') return failed(new Error('문구 등록 번호를 받지 못했어요'));
    uuid = found;
  } catch (e) { return failed(e); }
  try {
    const d = await call(f, '/brand-messages/send', auth, {
      targeting: 'F', messageType: 'FT', scheduleType: 'DIRECTLY', at: null, friendTemplateUuid: uuid, content: contentOf(m),
      adFlag: m.kind === 'ad' ? 'Y' : 'N', adult: 'N', pushAlarm: 'Y', buttons: [], replaceSms: 'N', webhooks: [], kakaoSenderKey: k.senderKey,
    });
    const id = (d.data as Json | undefined)?.campaignId ?? d.campaignId;
    return { status: 'sent', providerId: typeof id === 'string' ? id : null, error: null };
  } catch (e) {
    if (e instanceof SendgoError && e.status >= 400 && e.status < 500 && e.status !== 408) return failed(e);
    return { ...failed(e), status: 'unknown' };
  }
}
