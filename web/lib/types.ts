export type MessageKind = 'ad' | 'info';
/** 실제 발송은 카카오 화면에서 하므로 sent 는 사장님이 직접 표시한 때에만 쓴다. */
export type MessageState = 'draft' | 'needs_check' | 'ready' | 'sent';

export interface Result {
  delivered: number | null; // 보낸 수. 모르면 null (0 으로 치지 않는다)
  coupons: number | null;
  sales: number | null;
  source: string;
}

export interface Message {
  id: string;
  name: string;
  kind: MessageKind;
  title: string;
  body: string;
  state: MessageState;
  target: string;
  sendAt: string | null;
  updatedAt: string;
  missing: string[];
  result: Result | null;
  /** 점검에서 사장님이 직접 확인한 것. 글을 고치면 사라져서 다시 확인한다 */
  check?: { consent?: boolean; notAd?: boolean };
  people?: number | null; // 보낼 사람 수 (예상 비용 계산용)
  coupon?: string; // 쿠폰 혜택. 비어 있으면 쿠폰 없는 메시지
  couponDays?: number; // 보낸 날부터 쓸 수 있는 날 수
  sample?: boolean; // 예시 그대로인 것. 고치면 사라져 내 메시지가 된다
}

/** 손님 한 명 한 명이 아니라 '언제 어디서 받은 동의인지' 묶음으로만 적는다. */
export interface ConsentBatch {
  id: string;
  label: string;
  path: string;
  wording: string;
  count: number;
  consentedAt: string | null; // YYYY-MM-DD, 모르면 null
  confirmedAt: string | null; // 마지막으로 2년 확인을 한 날
  sample?: boolean;
}

export interface Store {
  name: string;
  sender: string;
  phone: string;
  optOut: string;
  channelUrl: string;
  unitPrice: string; // 한 건 값(원). 사장님이 확인해 적은 값만 쓴다
  priceSource: string;
  budget: string; // 한 달 메시지 예산(원)
}

/** 자주 쓰는 문구. [메뉴] 처럼 대괄호로 쓴 곳은 사장님이 채울 자리다. */
export interface Template {
  id: string;
  name: string;
  kind: MessageKind;
  title: string;
  body: string;
}

export interface AppData {
  sample: boolean;
  touched: boolean; // 예시를 고치거나 지운 적이 있으면 다시 만들지 않는다
  store: Store;
  messages: Message[];
  consents: ConsentBatch[];
  templates: Template[];
}
