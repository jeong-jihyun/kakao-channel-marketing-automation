'use client';
import { useState } from 'react';
import { clearSample, restoreSample, saveStore, useAppData } from '@/lib/store';
import type { Store } from '@/lib/types';
import { toast } from './toast';
import { PageHead } from './ui';

const FIELDS: { key: keyof Store; label: string; hint: string; type?: string; max: number }[] = [
  { key: 'name', label: '가게 이름', hint: '화면에 보이는 이름이에요', max: 30 },
  { key: 'sender', label: '보내는 사람 이름', hint: '광고 메시지에 적을 가게나 회사 이름이에요', max: 40 },
  { key: 'phone', label: '보내는 사람 연락처', hint: '손님이 연락할 수 있는 번호예요', type: 'tel', max: 20 },
  { key: 'optOut', label: '수신거부 방법', hint: '예: 채널 홈에서 채널 차단', max: 60 },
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
  return (
    <>
      <PageHead title="마이">메시지에 들어갈 가게 정보를 적어 두세요.</PageHead>
      <div className="cols">
        <StoreForm key={JSON.stringify(data.store)} store={data.store} />
        <div className="stack">
          <section className="panel" id="sample">
            <h2>{data.sample ? '예시 데이터를 보고 있어요' : '내 데이터를 쓰고 있어요'}</h2>
            <p>{data.sample ? '화면 속 메시지, 손님 수, 매출은 모두 예시예요. 지우면 빈 화면에서 내 가게로 시작해요.' : '기록은 지금 이 기기에만 저장돼요. 예시로 돌아가면 적어 둔 메시지와 동의 기록이 지워져요.'}</p>
            {data.sample
              ? <button type="button" className="btn light" onClick={() => { clearSample(); toast('예시를 지웠어요'); }}>예시 지우고 시작하기</button>
              : <button type="button" className="btn light" onClick={() => {
                  if (data.messages.length + data.consents.length > 0 && !window.confirm('적어 둔 메시지와 동의 기록을 지우고 예시로 돌아갈까요?')) return;
                  restoreSample(); toast('예시를 다시 불러왔어요');
                }}>예시 다시 보기</button>}
          </section>
          <section className="panel plain">
            <h2>단골톡이 하지 않는 일</h2>
            <p>손님에게 메시지를 직접 보내지 않아요. 보내기는 카카오 화면에서 사장님이 해요.</p>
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
