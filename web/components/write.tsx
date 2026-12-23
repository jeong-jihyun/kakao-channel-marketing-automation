'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronLeft, X } from 'lucide-react';
import { kstDate } from '@/lib/core';
import { activeSend, useSends } from '@/lib/sends';
import { keepWriting, loadWriting, removeTemplate, saveMessage, saveTemplate, useAppData } from '@/lib/store';
import type { Template } from '@/lib/types';
import { BODY_MAX, COUPON_DAYS, COUPON_MAX, TARGETS, TEMPLATES, TITLE_MAX, adWords, blanks, checkForm, emptyForm, fillStore, toForm, toMessage, type Form, type FormErrors } from '@/lib/writing';
import { toast } from './toast';
import { Empty, PageHead, Segment } from './ui';

export function Write() {
  const q = useSearchParams();
  const id = q.get('id');
  const copy = q.get('copy');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') ?? '') ? q.get('date')! : '';
  return <Editor key={`${id}|${copy}|${date}`} id={id} copy={copy} date={date} />;
}

const back = <Link href="/messages" className="back"><ChevronLeft size={20} aria-hidden />메시지 목록</Link>;

function Editor({ id, copy, date }: { id: string | null; copy: string | null; date: string }) {
  const data = useAppData()!;
  const router = useRouter();
  const locked = activeSend(useSends(), id ?? '');
  const source = data.messages.find((m) => m.id === (id ?? copy));
  const draftKey = id ? `edit:${id}` : copy ? `copy:${copy}` : `new${date}`;
  const start: Form = source ? { ...toForm(source), ...(copy ? { date: '', time: '', name: `${source.name} 복사본` } : {}) } : { ...emptyForm, date };

  const [kept] = useState(() => loadWriting<Form>(draftKey));
  const [form, setForm] = useState<Form>({ ...emptyForm, ...(kept ?? start) });
  const [restored, setRestored] = useState(kept !== null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [custom, setCustom] = useState(form.target !== '' && !TARGETS.includes(form.target));

  const set = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    keepWriting(draftKey, next);
  };

  if ((id || copy) && !source) return <>{back}<Empty title="메시지를 찾을 수 없어요">지웠거나 다른 기기에서 쓴 메시지일 수 있어요.</Empty></>;
  if (id && source?.state === 'sent') return <>{back}<Empty title="이미 보낸 메시지예요">기록이 바뀌지 않도록 고칠 수 없어요. 목록에서 '복사해서 새로 쓰기'를 눌러 주세요.</Empty></>;

  if (locked) return <>{back}<Empty title="예약된 메시지예요">고치려면 먼저 예약을 취소해 주세요. <Link className="link" href={`/messages/send?id=${id}`}>예약 보기</Link></Empty></>;

  const text = `${form.title}\n${form.body}${form.coupon.trim() ? `\n쿠폰 ${form.coupon}` : ''}`;
  const left = blanks(text);
  const adLike = form.kind === 'info' ? adWords(text) : [];

  const put = (t: Pick<Template, 'title' | 'body'> & { kind?: Template['kind'] }) => {
    const before = form;
    set({ title: fillStore(t.title, data.store.name), body: fillStore(t.body, data.store.name), ...(t.kind ? { kind: t.kind } : {}) });
    setErrors({});
    document.getElementById('w-title')?.scrollIntoView({ block: 'center' });
    if (before.title || before.body) toast('문구를 바꿨어요', { label: '되돌리기', run: () => { setForm(before); keepWriting(draftKey, before); } });
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const goCheck = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value !== 'later';
    const found = checkForm(form, new Date());
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(first === 'when' ? 'w-date' : `w-${first}`)?.focus(); return; }
    const m = { ...toMessage(form, id ?? crypto.randomUUID(), new Date()), people: source?.people ?? null };
    if (!saveMessage(m)) { toast('이 브라우저에서는 저장할 수 없어요. 사생활 보호 모드를 꺼 주세요'); return; }
    keepWriting(draftKey, null);
    toast('메시지를 저장했어요');
    router.push(`/messages${goCheck ? '/check' : ''}?id=${m.id}`);
  };

  const saveAsMine = () => {
    if (!form.title.trim() || !form.body.trim()) { toast('제목과 내용을 먼저 적어 주세요'); return; }
    saveTemplate({ id: crypto.randomUUID(), name: form.name.trim() || form.title.trim(), kind: form.kind, title: form.title.trim(), body: form.body.trim() });
    toast('내 문구에 담았어요');
  };

  return (
    <>
      {back}
      <PageHead title={id ? '메시지 고치기' : '메시지 쓰기'} />
      <div className="cols write">
        <Helper mine={data.templates} store={data.store.name} kind={form.kind} onPick={put} />
        <form className="panel" onSubmit={submit} noValidate>
          {restored && <p className="note plain" style={{ marginTop: 0 }}>쓰던 글을 불러왔어요.
            <button type="button" onClick={() => { setForm(start); keepWriting(draftKey, null); setRestored(false); setErrors({}); }}>{source ? '처음으로 되돌리기' : '지우고 새로 쓰기'}</button></p>}

          <fieldset className="field">
            <legend>어떤 메시지인가요?</legend>
            <div className="choice">
              <button type="button" aria-pressed={form.kind === 'ad'} onClick={() => set({ kind: 'ad' })}>광고 메시지</button>
              <button type="button" aria-pressed={form.kind === 'info'} onClick={() => set({ kind: 'info' })}>안내 메시지</button>
            </div>
            <small>{form.kind === 'ad' ? '할인, 쿠폰, 새 메뉴처럼 가게를 알리는 메시지예요' : '쉬는 날, 영업시간처럼 알려야 할 것만 있는 메시지예요'}</small>
          </fieldset>

          <div className="field">
            <label htmlFor="w-title">제목</label>
            <input id="w-title" value={form.title} aria-invalid={!!errors.title} aria-describedby="w-title-h" onChange={(e) => set({ title: e.target.value })} />
            <Under id="w-title-h" error={errors.title} length={form.title.trim().length} max={TITLE_MAX} />
          </div>
          <div className="field">
            <label htmlFor="w-body">내용</label>
            <textarea id="w-body" value={form.body} aria-invalid={!!errors.body} aria-describedby="w-body-h" onChange={(e) => set({ body: e.target.value })} />
            <Under id="w-body-h" error={errors.body} length={form.body.trim().length} max={BODY_MAX} />
          </div>
          {left.length > 0 && <p className="note warn">채울 곳이 남았어요: {left.join(' ')}</p>}
          {adLike.length > 0 && <p className="note warn">{adLike.join(', ')} 같은 말이 있으면 광고로 봐야 할 수 있어요.
            <button type="button" onClick={() => set({ kind: 'ad' })}>광고로 바꾸기</button></p>}

          <div className="field">
            <label htmlFor="w-coupon">쿠폰 혜택</label>
            <input id="w-coupon" maxLength={COUPON_MAX} placeholder="예: 아메리카노 한 잔 무료" value={form.coupon} aria-invalid={!!errors.coupon} aria-describedby="w-coupon-h" onChange={(e) => set({ coupon: e.target.value })} />
            <small id="w-coupon-h" className={errors.coupon ? 'err' : undefined}>{errors.coupon ?? '적으면 손님마다 번호가 다른 쿠폰을 받아요. 비워 두면 쿠폰 없이 보내요'}</small>
            {form.coupon.trim() && <div className="choice" role="group" aria-label="쿠폰을 쓸 수 있는 기간" style={{ marginTop: 10 }}>
              {COUPON_DAYS.map((d) => <button key={d} type="button" aria-pressed={form.couponDays === d} onClick={() => set({ couponDays: d })}>{d}일 동안</button>)}</div>}
          </div>

          <fieldset className="field">
            <legend>누구에게 보내나요?</legend>
            <div className="choice">
              {TARGETS.map((t) => <button key={t} type="button" aria-pressed={!custom && form.target === t} onClick={() => { setCustom(false); set({ target: form.target === t ? '' : t }); }}>{t}</button>)}
              <button type="button" aria-pressed={custom} onClick={() => { setCustom(!custom); set({ target: '' }); }}>직접 적기</button>
            </div>
            {custom && <input aria-label="받을 사람 직접 적기" placeholder="예: 생일이 이번 달인 손님" maxLength={40} value={form.target} onChange={(e) => set({ target: e.target.value })} />}
            <small>자동 발송은 채널 친구 전체에게 나가요. 나머지는 직접 보낼 때 쓰는 메모예요</small>
          </fieldset>

          <fieldset className="field">
            <legend>언제 보내나요?</legend>
            <div className="two-in">
              <input id="w-date" type="date" aria-label="보낼 날짜" aria-describedby="w-when-h" min={kstDate(new Date())} value={form.date} aria-invalid={!!errors.when} onChange={(e) => set({ date: e.target.value })} />
              <input type="time" aria-label="보낼 시각" aria-describedby="w-when-h" value={form.time} aria-invalid={!!errors.when} onChange={(e) => set({ time: e.target.value })} />
            </div>
            <small id="w-when-h" className={errors.when ? 'err' : undefined}>{errors.when ?? '점검을 마치고 예약하면 이 시각에 저절로 나가요'}</small>
          </fieldset>

          <div className="field">
            <label htmlFor="w-name">목록에서 부를 이름</label>
            <input id="w-name" value={form.name} maxLength={30} aria-describedby="w-name-h" onChange={(e) => set({ name: e.target.value })} />
            <small id="w-name-h">손님에게는 보이지 않아요. 비워 두면 제목으로 보여요</small>
          </div>

          <div className="form-foot">
            <button className="btn" type="submit">저장하고 점검하기</button>
            <button className="btn light" type="submit" value="later">저장만 하기</button>
            <button className="btn text go" type="button" onClick={saveAsMine}>내 문구에 담기</button>
          </div>
        </form>
      </div>
    </>
  );
}

function Under({ id, error, length, max }: { id: string; error?: string; length: number; max: number }) {
  const over = length > max;
  return (
    <div className="under">
      <small id={id} className={error ? 'err' : undefined}>{error}</small>
      <small className={over ? 'err' : undefined}>{length.toLocaleString('ko-KR')} / {max.toLocaleString('ko-KR')}자</small>
    </div>
  );
}

type Tab = 'sample' | 'mine' | 'ai';
function Helper({ mine, store, kind, onPick: pick }: { mine: Template[]; store: string; kind: Template['kind']; onPick: (t: Pick<Template, 'title' | 'body'> & { kind?: Template['kind'] }) => void }) {
  const [tab, setTab] = useState<Tab>('sample');
  const [open, setOpen] = useState(false); // 폰에서만 접고 편다. 넓은 화면에서는 늘 보인다
  const onPick: typeof pick = (t) => { setOpen(false); pick(t); };
  return (
    <section className="panel help" aria-label="문구 도움" data-open={open}>
      <button type="button" className="help-head" aria-expanded={open} onClick={() => setOpen(!open)}>문구 도움 받기<ChevronDown size={22} aria-hidden /></button>
      <div className="help-body">
      <Segment label="문구 도움 고르기" value={tab} onChange={setTab} options={[['sample', '예시 문구'], ['mine', `내 문구 ${mine.length}`], ['ai', 'AI 초안']]} />
      {tab === 'sample' && <TemplateList list={TEMPLATES} store={store} onPick={onPick} />}
      {tab === 'mine' && (mine.length ? <TemplateList list={mine} store={store} onPick={onPick} removable /> : <p className="quiet">자주 쓰는 글을 쓴 뒤 '내 문구에 담기'를 누르면 여기에 모여요.</p>)}
      <div hidden={tab !== 'ai'}><AiDrafts store={store} kind={kind} onPick={onPick} /></div>
      </div>
    </section>
  );
}

function TemplateList({ list, store, onPick, removable }: { list: Template[]; store: string; onPick: (t: Template) => void; removable?: boolean }) {
  return (
    <ul className="templates">
      {list.map((t) => (
        <li key={t.id}>
          <button type="button" className="pick" onClick={() => onPick(t)}><b>{t.name}</b><small>{fillStore(t.title, store)}</small></button>
          {removable && <button type="button" className="drop" aria-label={`${t.name} 지우기`} onClick={() => { const undo = removeTemplate(t.id); toast('내 문구에서 지웠어요', { label: '되돌리기', run: undo }); }}><X size={18} aria-hidden /></button>}
        </li>
      ))}
    </ul>
  );
}

function AiDrafts({ store, kind, onPick }: { store: string; kind: Template['kind']; onPick: (t: { title: string; body: string }) => void }) {
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<{ title: string; body: string }[]>([]);
  const ask = async () => {
    if (topic.trim().length < 2) { setError('알리고 싶은 내용을 적어 주세요'); return; }
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, store, kind }) });
      const data = await res.json();
      if (res.ok) setDrafts(data.drafts); else setError(data.error?.message ?? 'AI가 답하지 못했어요');
    } catch { setError('인터넷 연결을 확인하고 다시 눌러 주세요'); }
    setBusy(false);
  };
  return (
    <>
      <div className="field" style={{ marginTop: 0 }}>
        <label htmlFor="ai-topic">무엇을 알리고 싶나요?</label>
        <textarea id="ai-topic" className="short" maxLength={200} value={topic} placeholder="예: 토요일까지 소금빵 두 개 사면 하나 더" aria-describedby="ai-h" onChange={(e) => setTopic(e.target.value)} />
        <small id="ai-h" className={error ? 'err' : undefined} role={error ? 'alert' : undefined}>{error || '적은 내용은 구글 AI로 보내져요. 손님 이름이나 전화번호는 적지 마세요'}</small>
      </div>
      <button type="button" className="btn light" style={{ marginTop: 14 }} disabled={busy} onClick={ask}>{busy ? '쓰는 중이에요' : '초안 3개 받기'}</button>
      {drafts.length > 0 && <div className="drafts">{drafts.map((d, i) => <button key={i} type="button" className="letter" onClick={() => onPick(d)}><b>{d.title}</b><p>{d.body}</p></button>)}
        <small>누르면 글에 들어가요. 사실과 맞는지 꼭 읽어 보세요.</small></div>}
    </>
  );
}
