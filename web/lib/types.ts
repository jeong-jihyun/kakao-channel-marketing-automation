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
}

export interface Store {
  name: string;
  sender: string;
  phone: string;
  optOut: string;
  channelUrl: string;
}

export interface AppData {
  sample: boolean;
  store: Store;
  messages: Message[];
  consents: ConsentBatch[];
}
