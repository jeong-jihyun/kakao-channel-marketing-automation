import type { Message, MessageKind, Template } from './types.ts';

export const TITLE_MAX = 40;
export const BODY_MAX = 950; // 제목과 합쳐 카카오 한도 1,000자를 넘지 않게
export const COUPON_MAX = 40;
export const LINK_ROOM = 70; // 쿠폰 주소가 붙을 자리
export const COUPON_DAYS = [7, 14, 30];
export const TARGETS = ['채널 친구 전체', '최근 방문한 손님'];

export interface Form { name: string; kind: MessageKind; title: string; body: string; target: string; date: string; time: string; coupon: string; couponDays: number }
export const emptyForm: Form = { name: '', kind: 'ad', title: '', body: '', target: '', date: '', time: '', coupon: '', couponDays: 14 };

/** 처음부터 들어 있는 예시 문구. {가게} 는 가게 이름으로 바뀐다. */
export const TEMPLATES: Template[] = [
  { id: 't1', name: '새 메뉴 소개', kind: 'ad', title: '새 메뉴 [메뉴], 오늘부터 만나요', body: '{가게}에 새 메뉴가 나왔어요.\n[맛이나 특징]\n[기간] 동안 오시면 [혜택] 드려요.' },
  { id: 't2', name: '할인 알리기', kind: 'ad', title: '[메뉴] [할인] 할인해요', body: '[기간] 동안 [메뉴] [할인] 할인해 드려요.\n이 메시지를 보여 주시면 돼요.' },
  { id: 't3', name: '비 오는 날', kind: 'ad', title: '비 오는 날엔 [메뉴] 어떠세요?', body: '오늘처럼 비 오는 날, 우산 들고 오시면 [혜택] 드려요.\n따뜻하게 준비해 둘게요.' },
  { id: 't4', name: '예약 마감 전', kind: 'ad', title: '[상품] 예약, [마감일]까지예요', body: '[상품] 예약은 [마감일]까지 받아요.\n수량이 정해져 있어서 일찍 마감될 수 있어요.\n예약은 이렇게 해 주세요: [예약 방법]' },
  { id: 't5', name: '한가한 시간 혜택', kind: 'ad', title: '[시간]에 오시면 더 좋아요', body: '[시간]에 오시는 분께 [혜택] 드려요.\n여유롭게 쉬다 가세요.' },
  { id: 't6', name: '단골 감사', kind: 'ad', title: '늘 와 주셔서 고맙습니다', body: '{가게}에 늘 와 주셔서 고맙습니다.\n감사한 마음으로 준비한 선물이에요: [혜택].\n[기간] 안에 들러 주세요.' },
  { id: 't7', name: '쉬는 날 안내', kind: 'info', title: '[날짜] 하루 쉬어요', body: '[날짜]에는 {가게} 문을 열지 않아요.\n[다시 여는 날]부터 평소처럼 문을 열어요.' },
  { id: 't8', name: '영업시간 바뀜', kind: 'info', title: '영업시간이 바뀌어요', body: '[시작일]부터 영업시간이 바뀌어요.\n새 영업시간: [새 영업시간]\n찾아오실 때 참고해 주세요.' },
];

export const fillStore = (text: string, store: string) => text.replaceAll('{가게}', store || '저희 가게');

/** 아직 채우지 않은 [칸] 목록 */
export const blanks = (text: string) => [...new Set(text.match(/\[[^[\]\n]{1,20}\]/g) ?? [])];

/** 안내 메시지에 섞이면 광고로 봐야 할 수 있는 말. 확정이 아니라 다시 보라고 알려 주는 용도다. */
export function adWords(text: string): string[] {
  const found = text.match(/할인|쿠폰|이벤트|증정|무료|특가|세일|적립|사은품|혜택|\d+\s*\+\s*\d+|\d+\s*%/g) ?? [];
  return [...new Set(found.map((w) => w.replace(/\s/g, '')))];
}

export type FormErrors = Partial<Record<'title' | 'body' | 'coupon' | 'when', string>>;
export function checkForm(f: Form, now: Date): FormErrors {
  const e: FormErrors = {};
  if (!f.title.trim()) e.title = '제목을 적어 주세요';
  else if (f.title.trim().length > TITLE_MAX) e.title = `제목은 ${TITLE_MAX}자 이내로 적어 주세요`;
  if (!f.body.trim()) e.body = '내용을 적어 주세요';
  else if (f.body.trim().length > BODY_MAX) e.body = `내용은 ${BODY_MAX.toLocaleString('ko-KR')}자 이내로 적어 주세요`;
  else if (f.coupon.trim() && f.body.trim().length > BODY_MAX - LINK_ROOM) e.body = `쿠폰을 넣으면 내용은 ${BODY_MAX - LINK_ROOM}자 이내로 적어 주세요`;
  if (f.coupon.trim().length > COUPON_MAX) e.coupon = `쿠폰 혜택은 ${COUPON_MAX}자 이내로 적어 주세요`;
  if (!!f.date !== !!f.time) e.when = f.date ? '보낼 시각도 골라 주세요' : '보낼 날짜도 골라 주세요';
  else if (f.date && !(Date.parse(toIso(f)!) > now.getTime())) e.when = '지금보다 뒤의 날짜와 시각을 골라 주세요';
  return e;
}
export const toIso = (f: Pick<Form, 'date' | 'time'>) => (f.date && f.time ? `${f.date}T${f.time}:00+09:00` : null);

export function toForm(m: Message): Form {
  const local = m.sendAt ? new Date(Date.parse(m.sendAt) + 9 * 3600_000).toISOString() : '';
  return { name: m.name, kind: m.kind, title: m.title, body: m.body, target: m.target === NO_TARGET ? '' : m.target, date: local.slice(0, 10), time: local.slice(11, 16), coupon: m.coupon ?? '', couponDays: m.couponDays ?? 14 };
}
export const NO_TARGET = '아직 정하지 않음';

/** 고치면 점검을 다시 받아야 하므로 늘 '쓰는 중'으로 돌아간다. */
export function toMessage(f: Form, id: string, now: Date): Message {
  return {
    id, kind: f.kind, name: f.name.trim() || f.title.trim(), title: f.title.trim(), body: f.body.trim(),
    target: f.target.trim() || NO_TARGET, sendAt: toIso(f), state: 'draft', updatedAt: now.toISOString(), missing: [], result: null,
    ...(f.coupon.trim() ? { coupon: f.coupon.trim(), couponDays: f.couponDays } : {}),
  };
}

const numbers = (s: string) => s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+/g) ?? [];
/** AI 초안에 사장님이 적지 않은 숫자(할인율, 날짜 등)가 있으면 버린다. */
export function acceptDraft(d: unknown, topic: string): d is { title: string; body: string } {
  const x = d as { title?: unknown; body?: unknown } | null;
  if (!x || typeof x.title !== 'string' || typeof x.body !== 'string') return false;
  if (!x.title.trim() || !x.body.trim() || x.title.length > TITLE_MAX || x.body.length > 400) return false;
  const known = new Set(numbers(topic));
  return numbers(x.title + ' ' + x.body).every((n) => known.has(n));
}
