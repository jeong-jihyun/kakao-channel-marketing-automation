import { addDays } from './core.ts';
import type { AppData, Message, Store } from './types.ts';

export const emptyStore: Store = { name: '', sender: '', phone: '', optOut: '', channelUrl: '', unitPrice: '', priceSource: '', budget: '' };
export const sampleStore: Store = { ...emptyStore, name: '단골빵집', sender: '단골빵집', phone: '02-000-0000' };

/** 날짜는 늘 오늘을 기준으로 만들어서 예시가 오래돼 보이지 않게 한다. */
export function makeSample(today: string): Pick<AppData, 'messages' | 'consents'> {
  const at = (offset: number, time: string) => `${addDays(today, offset)}T${time}:00+09:00`;
  const base = { kind: 'ad' as const, missing: [], result: null, sample: true };
  const messages: Message[] = [
    { ...base, id: 's1', name: '소금빵 2+1', title: '갓 구운 소금빵, 두 개 사면 하나 더', body: '오전 11시 30분부터 구운 순서대로 드려요. 쿠폰을 보여 주세요.', state: 'ready', target: '최근 방문한 손님', sendAt: at(2, '11:30'), updatedAt: at(0, '09:10'), people: 820, coupon: '소금빵 두 개 사면 하나 더', couponDays: 14, check: { consent: true } },
    { ...base, id: 's2', name: '딸기 케이크 예약 할인', title: '딸기 케이크 예약하면 10% 할인', body: '이번 주 안에 예약하시면 10% 할인해 드려요.', state: 'needs_check', target: '채널 친구 전체', sendAt: at(5, '10:00'), updatedAt: at(-1, '18:20'), missing: ['손님 동의'], people: 1240 },
    { ...base, id: 's3', name: '새해 영업시간 안내', kind: 'info', title: '새해 첫날은 쉬어요', body: '1월 1일은 쉬고 2일 아침 8시에 문을 열어요.', state: 'draft', target: '아직 정하지 않음', sendAt: null, updatedAt: at(-2, '15:40') },
    { ...base, id: 's4', name: '무화과 깜빠뉴 출시', title: '무화과 깜빠뉴가 나왔어요', body: '첫 주에는 아메리카노를 함께 드려요.', state: 'sent', target: '채널 친구 전체', sendAt: at(-9, '11:00'), updatedAt: at(-9, '11:05'), result: { delivered: 1240, coupons: 58, sales: 986000, source: '카카오 보고서와 매장 장부' } },
    { ...base, id: 's5', name: '비 오는 날 커피 할인', title: '비 오는 날엔 커피 1,000원 할인', body: '오늘 하루, 우산 들고 오시면 할인해 드려요.', state: 'sent', target: '최근 방문한 손님', sendAt: at(-18, '10:30'), updatedAt: at(-18, '10:32'), result: { delivered: 820, coupons: 36, sales: 514000, source: '카카오 보고서와 매장 장부' } },
    { ...base, id: 's6', name: '단골 손님 감사 쿠폰', title: '늘 와 주셔서 고맙습니다', body: '식빵 한 봉지를 사시면 잼을 드려요.', state: 'sent', target: '최근 방문한 손님', sendAt: at(-41, '11:30'), updatedAt: at(-41, '11:31'), result: { delivered: null, coupons: 92, sales: 1104000, source: '매장 장부' } },
  ];
  return {
    messages,
    consents: ([
      { id: 'c1', label: '계산대 QR로 받은 동의', path: '매장 QR 신청서', wording: '2025년 1월 문구', count: 212, consentedAt: addDays(today, -713), confirmedAt: null },
      { id: 'c2', label: '케이크 예약 때 받은 동의', path: '예약 신청서', wording: '2025년 9월 문구', count: 148, consentedAt: addDays(today, -290), confirmedAt: null },
      { id: 'c3', label: '개업 행사 때 받은 동의', path: '종이 응모권', wording: '기록 없음', count: 64, consentedAt: null, confirmedAt: null },
    ] as AppData['consents']).map((c) => ({ ...c, sample: true })),
  };
}
