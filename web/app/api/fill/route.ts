// 시험 데이터: 시험 발송을 만들고, 가짜 손님이 쿠폰을 받고 쓴 것까지 채운다. 실제 손님에게는 아무것도 가지 않는다.
import { randomUUID } from 'node:crypto';
import { kstDate } from '@/lib/core';
import { makeMany, TRIAL, TRIAL_BOOKED } from '@/lib/many';
import { makeSample } from '@/lib/sample';
import { fail, failFrom, readToken, rpc, sameOrigin, withShop } from '@/lib/server';
import type { Send } from '@/lib/sends';

export const maxDuration = 60;

export async function GET() {
  const token = await readToken();
  if (!token) return Response.json([]);
  try { return Response.json(await rpc('trial', { p_token: token })); } catch { return Response.json([]); }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, '이 앱에서만 쓸 수 있어요');
  const b = await req.json().catch(() => ({}));
  const shop = String(b?.shopName || '단골빵집').slice(0, 40);
  const today = kstDate(new Date());
  const all = [...makeSample(today).messages, ...makeMany(today).messages];
  try {
    await withShop(async (t) => {
      const had = (await rpc<{ sends: Send[] }>('status', { p_token: t })).sends;
      const book = (id: string, at: string | null) => {
        const m = all.find((x) => x.id === id)!;
        return rpc<string>('book', { p_token: t, p_message_id: id, p_mode: 'test', p_kind: m.kind, p_title: m.title, p_body: m.body, p_send_at: at, p_shop_name: shop, p_coupon: m.coupon ?? null, p_days: m.couponDays ?? 14 });
      };
      // 이미 채운 것은 다시 만들지 않는다
      const todo = TRIAL.filter(([id]) => !had.some((s) => s.message_id === id && (s.taken > 1 || s.status === 'scheduled')));
      const ids = await Promise.all(todo.map(([id]) => book(id, null)));
      await Promise.all(TRIAL_BOOKED.filter((id) => !had.some((s) => s.message_id === id)).map((id) => book(id, all.find((m) => m.id === id)!.sendAt)));
      const made = (await rpc<{ sends: Send[] }>('status', { p_token: t })).sends;
      const take = async (i: number) => {
        const [, taken, used] = todo[i];
        const code = made.find((s) => s.id === ids[i])!.code;
        for (let n = 0; n < taken; n += 5) {
          await Promise.all(Array.from({ length: Math.min(5, taken - n) }, async (_, k) => {
            const c = await rpc<{ number: string }>('take', { p_code: code, p_holder: randomUUID() });
            if (n + k < used) await rpc('use', { p_token: t, p_number: c.number, p_amount: 6000 + ((n + k) * 37 + i * 13) % 19 * 1100 });
          }));
        }
      };
      for (let i = 0; i < todo.length; i += 3) await Promise.all([i, i + 1, i + 2].filter((x) => x < todo.length).map(take));
    });
    return Response.json({ ok: true });
  } catch (e) { return failFrom(e); }
}
