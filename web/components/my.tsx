'use client';
import { useState } from 'react';
import Link from 'next/link';
import { clearSample, restoreSample, saveStore, useAppData } from '@/lib/store';
import type { Store } from '@/lib/types';
import { Connect } from './connect';
import { useSends } from '@/lib/sends';
import { Account } from './kakao';
import { FillButton } from './guide';
import { toast } from './toast';
import { PageHead } from './ui';

const FIELDS: { key: keyof Store; label: string; hint: string; type?: string; max: number }[] = [
  { key: 'name', label: '가게 이름', hint: '화면에 보이는 이름이에요', max: 30 },
  { key: 'sender', label: '보내는 사람 이름', hint: '광고 메시지에 적을 가게나 회사 이름이에요', max: 40 },
  { key: 'phone', label: '보내는 사람 연락처', hint: '손님이 연락할 수 있는 번호예요', type: 'tel', max: 20 },
  { key: 'optOut', label: '수신거부 방법', hint: '카카오가 자동으로 붙여 줘요. 따로 받는 번호가 있으면 적어 두세요', max: 60 },
  { key: 'channelUrl', label: '카카오톡 채널 주소', hint: '예: https://pf.kakao.com/_abcde', type: 'url', max: 100 },
];

function check(s: Store): Partial<Record<keyof Store, string>> {
  const e: Partial<Record<keyof Store, string>> = {};
  if (!s.name) e.name = '가게 이름을 적어 주세요';
  if (s.phone && !/^\d{8,12}$/.test(s.phone.replace(/[-\s]/g, ''))) e.phone = '숫자 8~12자리로 적어 주세요';
  if (s.channelUrl && !/^https?:\/\/pf\.kakao\.com\/\S+$/.test(s.channelUrl)) e.channelUrl = 'https://pf.kakao.com/ 로 시작하는 주소를 적어 주세요';
  return e;
}

export function My() {
  const data = useAppData()!;
  const { login } = useSends();
  return (
    <>
      <PageHead title="마이" art="my">메시지에 들어갈 가게 정보를 적어 두세요.</PageHead>
      <Account />
      <div className="cols">
        <StoreForm key={JSON.stringify(data.store)} store={data.store} />
        <div className="stack">
          <Connect />
          <section className="panel" id="sample">
            <h2>{data.sample ? '소식 메시지 예시를 보고 있어요' : '내 데이터를 쓰고 있어요'}</h2>
            <p>{data.sample ? '예시 메시지와 손님 수, 매출이 섞여 있어요. 지워도 직접 쓰거나 고친 것은 남아요.' : `${login ? '기록은 서버에 저장돼요.' : '기록은 지금 이 기기에만 저장돼요.'} 예시를 다시 불러와도 내 기록은 그대로 있어요.`}</p>
            <div className="actions gap"><FillButton light />{data.sample
              ? <button type="button" className="btn light" onClick={() => { clearSample(); toast('예시를 지웠어요'); }}>예시 지우고 시작하기</button>
              : <button type="button" className="btn light" onClick={() => { restoreSample(); toast('예시를 다시 불러왔어요'); }}>예시 다시 보기</button>}</div>
          </section>
          <section className="panel"><h2>소식 메시지가 처음이신가요?</h2><p>앱이 움직이는 순서를 예시와 함께 볼 수 있어요.</p><Link className="btn light" href="/guide">사용 순서 보기</Link></section>
          <section className="panel plain">
            <h2>알아 두세요</h2>
            <p>소식 메시지는 채널 친구 전체에게 나가고 전화번호가 필요 없어요. 쿠폰 행사 명단의 번호는 잠가서 보관하고, 행사가 끝나고 30일 뒤에 지워요.</p>
            <p>점검은 빠뜨린 것을 찾는 도구이고, 법에 맞는지 보증하지는 않아요.</p>
            <p>단골톡은 카카오가 만든 서비스가 아니에요.</p>
          </section>
        </div>
      </div>
    </>
  );
}

function StoreForm({ store }: { store: Store }) {
  const [form, setForm] = useState(store);
  const [errors, setErrors] = useState<Partial<Record<keyof Store, string>>>({});
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as unknown as Store;
    const found = check(trimmed);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`f-${first}`)?.focus(); return; }
    toast(saveStore(trimmed) ? '가게 정보를 저장했어요' : '이 브라우저에서는 저장할 수 없어요. 사생활 보호 모드를 꺼 주세요');
  };
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>가게 정보</h2>
      {FIELDS.map(({ key, label, hint, type, max }) => (
        <div className="field" key={key}>
          <label htmlFor={`f-${key}`}>{label}</label>
          <input id={`f-${key}`} type={type ?? 'text'} maxLength={max} value={form[key]} aria-invalid={!!errors[key]} aria-describedby={`h-${key}`}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
          <small id={`h-${key}`} className={errors[key] ? 'err' : undefined}>{errors[key] ?? hint}</small>
        </div>
      ))}
      <button className="btn" type="submit">저장하기</button>
    </form>
  );
}
