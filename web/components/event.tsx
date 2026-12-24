'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { addDays, kstDate } from '@/lib/core';
import { parseNumber } from '@/lib/check';
import { COLORS, draw, drawUpload, loadFont, loadImage, TEMPLATES, toJpeg, type ArtInput } from '@/lib/art';
import { benefit, cond, days, FAKE_PHONES, feeOf, orderProblem, phoneOf, phonesIn, PRICE, SITE, title, type EventData, type Fee, type Kind, type Order } from '@/lib/event';
import { copy, post, useEvent, useEvents } from '@/lib/events';
import { dayLabel, num, timeLabel, won } from '@/lib/format';
import { useSends } from '@/lib/sends';
import { readSheet, readText } from '@/lib/sheet';
import { Art } from './art';
import { Qr } from './codes';
import { Result } from './event-result';
import { toast } from './toast';

const STEPS = [['order', '주문'], ['design', '디자인'], ['approve', '승인'], ['people', '명단·링크'], ['send', '자동 발송'], ['result', '결과·정산']] as const;
type Step = (typeof STEPS)[number][0];
type P = { e: EventData; reload: () => Promise<void>; go: (s: Step) => void };

export function EventScreen({ id }: { id: string | null }) {
  const { data: e, error, reload } = useEvent(id);
  const router = useRouter(); const q = useSearchParams();
  const max = !e ? 0 : !e.art ? 1 : !e.approvedAt ? 2 : 5;
  const asked = STEPS.findIndex(([s]) => s === q.get('step'));
  const at = Math.min(asked < 0 ? max : asked, max);
  const bar = useRef<HTMLOListElement>(null);
  const go = (s: Step) => { router.push(`/event/${id}?step=${s}`, { scroll: false }); window.scrollTo(0, 0); };
  useEffect(() => { const b = bar.current, x = b?.children[at] as HTMLElement | undefined; if (b && x) b.scrollLeft = x.offsetLeft - b.clientWidth / 2 + x.clientWidth / 2; }, [at, e]);
  if (id && !e) return error ? <div className="empty"><b>행사를 열지 못했어요</b><p>{error}</p><Link href="/" className="btn light">행사 목록으로</Link></div> : <div className="loading" role="status"><span className="sr">불러오는 중</span><i /><i /></div>;
  const p = { e: e!, reload, go };
  return (
    <>
      <Link href="/" className="back"><ChevronLeft size={20} aria-hidden />쿠폰 행사</Link>
      <nav aria-label="진행 단계"><ol className="steps" ref={bar}>{STEPS.map(([s, t], i) => <li key={s}><button type="button" aria-current={i === at ? 'step' : undefined} disabled={i > max || !e} onClick={() => go(s)}>{i + 1}. {t}</button></li>)}</ol></nav>
      {at === 0 ? <OrderStep key={e?.rev ?? 0} e={e} reload={reload} /> : at === 1 ? <DesignStep {...p} /> : at === 2 ? <ApproveStep {...p} /> : at === 3 ? <PeopleStep {...p} /> : at === 4 ? <SendStep {...p} /> : <ResultStep {...p} />}
    </>
  );
}

const Pick = <T extends string | number>({ label, value, options, onChange, off }: { label: string; value: T; options: [T, string, string?][]; onChange: (v: T) => void; off?: boolean }) => (
  <div className={`pick${options.some((o) => o[2]) ? ' big' : ''}`} role="group" aria-label={label}>{options.map(([v, t, d]) => <button key={v} type="button" disabled={off} aria-pressed={v === value} onClick={() => onChange(v)}>{t}{d && <small>{d}</small>}</button>)}</div>
);
const Locked = () => <p className="tip">승인이 끝나서 바꿀 수 없어요. 다르게 하려면 새 쿠폰을 만들어 주세요.</p>;
const Preview = ({ e, children }: { e: EventData; children?: React.ReactNode }) => (
  <figure className="ticket-card">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/art/${e.code}?v=${e.rev}`} alt={`${e.shop} ${title(e)} 쿠폰 그림`} width={720} height={720} /><figcaption>{children ?? <span className="note">여기에 번호와 바코드가 들어가요</span>}<span className="note">{cond(e)}<br />{days(e)}</span></figcaption></figure>
);

/* 1. 주문 */
function OrderStep({ e, reload }: { e: EventData | null; reload: () => Promise<void> }) {
  const router = useRouter(); const list = useEvents(); const today = kstDate(new Date());
  const [f, setF] = useState(() => ({ shop: e?.shop ?? '', kind: (e?.kind ?? 'won') as Kind, val: e ? String(e.val || '') : '2000', gift: e?.gift ?? '', cap: e?.cap ? String(e.cap) : '5000', min: e ? String(e.min) : '10000', qty: String(e?.qty ?? 100), from: e?.from ?? today, to: e?.to ?? addDays(today, 14), need: String(e?.need || 10) }));
  const [stamp, setStamp] = useState(!!e?.need);
  const [bad, setBad] = useState<{ at: string; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const off = !!e?.approvedAt; const set = (k: keyof typeof f) => (v: string) => { setF({ ...f, [k]: v }); setBad(null); };
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const n = (s: string) => parseNumber(s) ?? NaN;
    const o: Order = { shop: f.shop.trim(), kind: f.kind, val: f.kind === 'gift' ? 0 : n(f.val), gift: f.kind === 'gift' ? f.gift.trim() : '', cap: f.kind === 'pct' ? n(f.cap) : 0, min: n(f.min || '0'), qty: n(f.qty), from: f.from, to: f.to, need: stamp ? n(f.need) : 0 };
    const wrong = orderProblem(o, today);
    if (wrong) { setBad(wrong); document.getElementById(`o-${wrong.at}`)?.focus(); return; }
    setBusy(true); const r = await post<{ id: string }>('/api/event', { do: 'order', id: e?.id, order: o }); setBusy(false);
    if (!r.ok) { setBad({ at: '', text: r.message }); return; }
    await reload(); router.push(`/event/${r.data.id}?step=design`);
  };
  const F = (k: keyof typeof f, label: string, o: { unit?: string; type?: string; hint?: string; max?: number; list?: string } = {}) => (
    <div className="field"><label htmlFor={`o-${k}`}>{label}</label><div className={o.unit ? 'unit' : undefined}><input id={`o-${k}`} type={o.type ?? 'text'} inputMode={o.unit ? 'numeric' : undefined} list={o.list} disabled={off} maxLength={o.type ? undefined : o.max ?? 11} value={f[k]} aria-invalid={bad?.at === k} aria-describedby={`h-${k}`} onChange={(x) => set(k)(x.target.value)} />{o.unit && <span aria-hidden>{o.unit}</span>}</div>
      <small id={`h-${k}`} className={bad?.at === k ? 'err' : undefined}>{bad?.at === k ? bad.text : o.hint}</small></div>
  );
  return (
    <form onSubmit={submit} noValidate>
      <div className="step-head"><span className="who">업주가 정해요</span><h1>어떤 쿠폰을 뿌릴까요?</h1></div>
      {off && <Locked />}
      {F('shop', '가게 이름', { max: 20, list: 'shops' })}<datalist id="shops">{list.data?.clients.map((c) => <option key={c.name} value={c.name} />)}</datalist>
      <fieldset className="field"><legend>쿠폰 종류</legend><Pick label="쿠폰 종류" off={off} value={stamp ? 'stamp' : 'once'} options={[['once', '프로모션', '받으면 바로 한 번 써요'], ['stamp', '적립식', '올 때마다 도장을 모아요']]} onChange={(v) => { const s = v === 'stamp'; setStamp(s); setBad(null); if (!e) setF({ ...f, kind: s ? 'gift' : 'won', val: '2000', min: s ? '0' : '10000', to: addDays(f.from || today, s ? 90 : 14) }); }} /></fieldset>
      {stamp && F('need', '몇 번 오면 드릴까요?', { unit: '번', max: 2, hint: '한 번 올 때 도장 1개예요. 2번부터 20번까지' })}
      <fieldset className="field"><legend>{stamp ? '다 모으면 드릴 혜택' : '혜택'}</legend><Pick label="혜택" off={off} value={f.kind} options={[['won', '금액 할인'], ['pct', '비율 할인'], ['gift', '무료로 드림']]} onChange={(kind) => { setF({ ...f, kind, val: kind === 'pct' ? '10' : '2000' }); setBad(null); }} /></fieldset>
      <div className="pair">{f.kind === 'gift' ? F('gift', '무엇을 드릴까요?', { max: 12, hint: '예: 음료 1잔' }) : F('val', '얼마나 깎아 줄까요?', { unit: f.kind === 'won' ? '원' : '%' })}{f.kind === 'pct' && F('cap', '한 번에 최대', { unit: '원', hint: '많이 산 손님에게 너무 깎이지 않게 해요' })}{F('min', stamp ? '얼마 이상 사면 찍을까요?' : '얼마 이상 살 때', { unit: '원', hint: '조건이 없으면 0' })}</div>
      {F('qty', stamp ? '몇 명에게 줄까요?' : '몇 장 만들까요?', { unit: stamp ? '명' : '장', hint: stamp ? '한 사람이 한 장에 도장을 모아요' : '한 장에 번호가 하나씩 들어가요' })}
      <div className="pair">{F('from', '시작하는 날', { type: 'date' })}{F('to', '끝나는 날', { type: 'date' })}</div>
      {bad?.at === '' && <p className="note bad" role="alert">{bad.text}</p>}
      {!off && <div className="form-foot"><button className="btn" disabled={busy}>{busy ? '저장하고 있어요' : e ? '고치고 디자인으로' : '주문하고 디자인하기'}</button></div>}
    </form>
  );
}

/* 2. 디자인 */
function DesignStep({ e, reload, go }: P) {
  const list = TEMPLATES.filter((t) => e.need || !t.need); const headOf = (t: (typeof TEMPLATES)[number]) => (e.need && !t.need ? `${e.need}번 오면 드려요` : t.head);
  const first = list.find((t) => t.id === e.design?.tpl) ?? list[0];
  const [mode, setMode] = useState<'tpl' | 'up'>(e.design?.mode ?? 'tpl'); const [tpl, setTpl] = useState(first.id);
  const [color, setColor] = useState(e.design?.color ?? first.color); const [head, setHead] = useState(e.design ? e.head : headOf(first));
  const [img, setImg] = useState<Partial<Record<'photo' | 'logo' | 'up', HTMLImageElement>>>({});
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const up = useRef<HTMLCanvasElement>(null);
  const base = useMemo(() => ({ shop: e.shop, kind: e.kind, val: e.val, gift: e.gift, need: e.need }), [e.shop, e.kind, e.val, e.gift, e.need]);
  const input: ArtInput = { ...base, tpl, color, head, photo: img.photo, logo: img.logo };
  useEffect(() => { if (mode === 'up' && img.up && up.current) drawUpload(up.current, img.up); }, [mode, img.up]);
  if (e.approvedAt) return <><div className="step-head"><h1>쿠폰 디자인</h1></div><Locked /><Preview e={e} /></>;
  const choose = (t: (typeof TEMPLATES)[number]) => { if (list.some((x) => headOf(x) === head) || !head) setHead(headOf(t)); setTpl(t.id); setColor(t.color); };
  const file = (k: 'photo' | 'logo' | 'up', label: string, hint: string) => (
    <div className="field"><label htmlFor={`d-${k}`}>{label}</label><input id={`d-${k}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={async (x) => { const f = x.target.files?.[0]; if (!f) return; setError(''); try { const i = await loadImage(f); setImg((o) => ({ ...o, [k]: i })); } catch { setError('이 그림은 열 수 없어요. JPG나 PNG로 올려 주세요'); } }} /><small>{hint}</small>
      {img[k] && <button type="button" className="btn text go" onClick={() => { setImg((o) => ({ ...o, [k]: undefined })); (document.getElementById(`d-${k}`) as HTMLInputElement).value = ''; }}>올린 그림 빼기</button>}</div>
  );
  const save = async () => {
    if (mode === 'up' && !img.up) { setError('시안 그림을 먼저 골라 주세요'); return; }
    setBusy(true); setError('');
    try {
      const c = document.createElement('canvas');
      if (mode === 'up') drawUpload(c, img.up!); else { await loadFont(`${head}${e.shop}${benefit(e)}`); draw(c, input); }
      const r = await post('/api/event', { do: 'art', id: e.id, art: toJpeg(c), design: { mode, tpl, color }, head });
      if (!r.ok) setError(r.message); else { await reload(); go('approve'); }
    } catch { setError('그림을 만들지 못했어요. 다른 그림으로 해 주세요'); }
    setBusy(false);
  };
  return (
    <div className="cols ev">
      <div>
        <div className="step-head"><span className="who">업주나 우리가 해요</span><h1>쿠폰 디자인을 정해요</h1><p>템플릿을 고르고 글자만 바꾸면 돼요. 이미 만든 시안이 있으면 그대로 올려도 돼요.</p></div>
        <Pick label="디자인 방법" value={mode} options={[['tpl', '템플릿으로 만들기'], ['up', '시안 올리기']]} onChange={(m) => { setMode(m); setError(''); }} />
        {mode === 'tpl' ? <>
          <div className="tpls">{list.map((t) => <button key={t.id} type="button" aria-pressed={t.id === tpl} onClick={() => choose(t)}><Art input={t.id === tpl ? input : { ...base, tpl: t.id, color: t.color, head: headOf(t) }} /><b>{t.name}</b><small>{t.when}</small></button>)}</div>
          <fieldset className="field"><legend>색</legend><Pick label="색" value={color} options={COLORS.map((c, i) => [i, c.name])} onChange={setColor} /></fieldset>
          <div className="field"><label htmlFor="d-head">한 줄 문구</label><input id="d-head" maxLength={26} value={head} onChange={(x) => setHead(x.target.value)} /><small>카톡 메시지에도 함께 들어가요</small></div>
          {tpl === 'photo' ? file('photo', '음식 사진', '위쪽을 채워요. 가로로 긴 사진이 좋아요') : tpl !== 'ticket' && file('logo', '가게 로고', '없어도 돼요')}
        </> : <>
          {file('up', '시안 그림', '정사각형, 가로세로 720픽셀 이상을 권해요. 바코드 자리는 비워 두지 않아도 돼요')}
          <div className="field"><label htmlFor="d-head">카톡에 함께 보낼 한 줄</label><input id="d-head" maxLength={26} value={head} onChange={(x) => setHead(x.target.value)} /><small>그림에는 들어가지 않아요</small></div>
          <p className="tip">그림에 적힌 혜택과 기간이 주문한 내용({title(e)}, {days(e)})과 같은지 꼭 확인해 주세요.</p>
        </>}
        {error && <p className="note bad" role="alert">{error}</p>}
        <div className="form-foot"><button type="button" className="btn" disabled={busy} onClick={save}>{busy ? '그림을 만들고 있어요' : '이 디자인으로 하기'}</button></div>
      </div>
      <aside><figure className="ticket-card">{mode === 'tpl' ? <Art input={input} label="쿠폰 그림 미리보기" /> : img.up ? <canvas ref={up} className="art" role="img" aria-label="올린 시안 미리보기" /> : <div className="noart">시안을 고르면 여기에 보여요</div>}<figcaption><span className="note">여기에 번호와 바코드가 들어가요</span><span className="note">{cond(e)}<br />{days(e)}</span></figcaption></figure></aside>
    </div>
  );
}

/* 3. 승인 */
export const Summary = ({ e }: { e: EventData }) => <dl className="sheet"><div><dt>가게</dt><dd>{e.shop}</dd></div><div><dt>종류</dt><dd>{e.need ? '적립식' : '프로모션'}</dd></div><div><dt>혜택</dt><dd>{title(e)}</dd></div><div><dt>조건</dt><dd>{cond(e)}</dd></div><div><dt>장수</dt><dd>{num(e.qty)}장</dd></div><div><dt>기간</dt><dd>{days(e)}</dd></div></dl>;
function ApproveStep({ e, reload, go }: P) {
  const [busy, setBusy] = useState(false); const link = `${SITE}/o/${e.ownerKey}`;
  const act = async (body: object, next?: Step) => { setBusy(true); const r = await post('/api/event', { id: e.id, ...body }); await reload(); setBusy(false); if (!r.ok) toast(r.message); else if (next) go(next); };
  const ask = async () => {
    const text = `${e.shop} 쿠폰 시안이 나왔어요. 확인하고 승인해 주세요.`;
    if (navigator.share) { try { await navigator.share({ text, url: link }); return; } catch (x) { if ((x as Error).name === 'AbortError') return; } }
    toast((await copy(`${text}\n${link}`)) ? '업주에게 보낼 글과 주소를 복사했어요' : '복사하지 못했어요. 아래 주소를 길게 눌러 복사해 주세요');
  };
  return (
    <div className="cols ev">
      <div>
        <div className="step-head"><span className="who">업주가 확인해요</span><h1>{e.approvedAt ? '승인이 끝났어요' : '이대로 만들까요?'}</h1><p>{e.approvedAt ? `${e.approvedBy === 'owner' ? '업주가' : '이 화면에서'} ${dayLabel(e.approvedAt)} ${timeLabel(e.approvedAt)}에 승인했어요. 서로 다른 번호 ${num(e.qty)}개를 만들었어요.` : '승인하면 번호가 만들어지고, 그 뒤에는 내용을 바꿀 수 없어요.'}</p></div>
        <Summary e={e} />
        <section className="block"><h2>요금 방식</h2>{e.approvedAt ? <p>{e.fee === 'event' ? '행사 한 건당' : '쿠폰 한 장당'}</p> : <Pick<Fee> label="요금 방식" off={busy} value={e.fee} options={[['event', '행사 한 건당', `한 번에 ${won(PRICE.event)}`], ['each', '쿠폰 한 장당', `${PRICE.each}원 × ${num(e.qty)}장 = ${won(feeOf('each', e.qty))}`]]} onChange={(fee) => act({ do: 'fee', fee })} />}
          <dl className="sheet"><div className="total"><dt>업주가 낼 돈</dt><dd>{won(e.feeAmount)}</dd></div></dl></section>
        {e.approvedAt ? <div className="form-foot"><button type="button" className="btn" onClick={() => go('people')}>명단·링크로 가기</button></div> : <>
          <div className="form-foot"><button type="button" className="btn" disabled={busy} onClick={() => act({ do: 'approve' }, 'people')}>{busy ? '만들고 있어요' : '여기서 바로 승인하기'}</button><button type="button" className="btn light" disabled={busy} onClick={ask}>업주에게 승인 부탁하기</button></div>
          <p className="note">업주는 로그인 없이 주소만 열어 승인할 수 있어요. 행사가 시작되면 같은 주소에서 결과를 봐요.</p><p className="addr">{link}</p></>}
      </div>
      <aside><Preview e={e} /></aside>
    </div>
  );
}

/* 4. 명단과 링크 */
function PeopleStep({ e, reload, go }: P) {
  const [phones, setPhones] = useState<string[] | null>(null); const [name, setName] = useState(''); const [text, setText] = useState('');
  const [agreed, setAgreed] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [res, setRes] = useState<{ ok: number; bad: number; dup: number; stop: number; over: number } | null>(null);
  const fixed = !!e.sendStatus && e.sendStatus !== 'failed';
  const load = (list: string[], from: string) => { setRes(null); setName(from); if (!list.length) { setPhones(null); setError('휴대폰 번호를 찾지 못했어요. 번호가 적힌 줄이 있는지 확인해 주세요'); } else if (list.length > 10_000) { setPhones(null); setError('한 번에 10,000명까지 올릴 수 있어요'); } else { setError(''); setPhones(list); } };
  const open = async (f?: File) => { if (!f) return; try { load(phonesIn(await readSheet(f)), f.name); } catch (x) { setPhones(null); setError((x as Error).message === 'XLS' ? '예전 엑셀 파일(.xls)이에요. 엑셀에서 .xlsx로 다시 저장해 올려 주세요' : '파일을 읽지 못했어요. 엑셀(.xlsx)이나 CSV로 올려 주세요'); } };
  const send = async () => {
    if (!agreed) { setError('광고를 받겠다고 한 손님인지 확인하고 표시해 주세요'); return; }
    setBusy(true); setError(''); const r = await post<NonNullable<typeof res>>('/api/event', { do: 'people', id: e.id, phones: phones!.map((p) => phoneOf(p) ?? p), agreed }); setBusy(false);
    if (!r.ok) { setError(r.message); return; }
    setRes(r.data); setPhones(null); setText(''); await reload();
  };
  const url = (s: string) => `${SITE}/e/${e.code}?s=${s}`;
  return (
    <div className="cols ev even">
      <div>
        <div className="step-head"><span className="who">업주가 명단을 줘요</span><h1>누구에게 보낼까요?</h1><p>엑셀에서 휴대폰 번호만 찾아 읽어요. 이름은 저장하지 않아요.</p></div>
        {e.n.listed > 0 && <div className="box"><h2>{num(e.n.listed)}명에게 보낼 수 있어요</h2>{res && <p>{[res.dup && `중복 ${res.dup}`, res.bad && `틀린 번호 ${res.bad}`, res.stop && `그만 받는 손님 ${res.stop}`, res.over && `장수보다 많은 ${res.over}`].filter(Boolean).join(', ') || '모두 보낼 수 있는 번호예요'}{(res.dup || res.bad || res.stop || res.over) ? '명을 뺐어요' : ''}</p>}<div className="actions"><button type="button" className="btn" onClick={() => go('send')}>{fixed ? '발송 상태 보기' : '보낼 때 정하기'}</button></div></div>}
        {res && !res.ok && <p className="note bad" role="alert">보낼 수 있는 번호가 없어요. 명단을 확인해 주세요.</p>}
        {fixed ? <p className="tip">발송을 예약했거나 보낸 뒤라 명단을 바꿀 수 없어요.</p> : <>
          <div className="field"><label htmlFor="p-file">{e.n.listed ? '명단 다시 올리기' : '엑셀 파일 올리기'}</label><input id="p-file" type="file" accept=".xlsx,.csv,.txt" onChange={(x) => open(x.target.files?.[0])} /><small>.xlsx와 CSV를 읽어요. 앞의 0이 빠진 번호도 알아서 고쳐요</small></div>
          <details className="manual"><summary>번호를 붙여 넣기</summary><div className="field"><label className="sr" htmlFor="p-text">번호 붙여 넣기</label><textarea id="p-text" className="short" value={text} placeholder={'010-0000-1001\n010-0000-1002'} onChange={(x) => setText(x.target.value)} /></div><button type="button" className="btn light" onClick={() => load(phonesIn(readText(text)), '붙여 넣은 번호')}>이 번호 읽기</button></details>
          <button type="button" className="btn text go" onClick={() => load(phonesIn(FAKE_PHONES.map((p) => [p])), '가짜 번호')}>가짜 번호 16개로 해 보기</button>
          {phones && <div className="box"><h2>{num(phones.length)}줄을 읽었어요</h2><p>{name}</p><label className="confirm"><input type="checkbox" checked={agreed} onChange={(x) => { setAgreed(x.target.checked); setError(''); }} />카톡 광고를 받겠다고 한 손님이에요</label><div className="actions"><button type="button" className="btn" disabled={busy} onClick={send}>{busy ? '거르고 있어요' : '명단 올리기'}</button></div></div>}
        </>}
        {error && <p className="note bad" role="alert">{error}</p>}
        <p className="footnote">번호는 잠가서 보관하고, 행사가 끝나고 30일 뒤에 저절로 지워요.</p>
      </div>
      <aside>
        <h2>명단 없이 링크로 뿌리기</h2><p className="note">업주가 직접 올릴 때 써요. 곳마다 링크가 달라서 어디서 왔는지 알 수 있어요. 남은 쿠폰은 {num(e.n.left)}장이에요.</p>
        <ul className="links">{[['talk', '카톡 채널에 올릴 링크'], ['text', '문자에 넣을 링크']].map(([s, t]) => <li key={s}><div><b>{t}</b><span className="addr">{url(s)}</span></div><button type="button" className="btn light" onClick={async () => toast((await copy(url(s))) ? '링크를 복사했어요' : '복사하지 못했어요. 주소를 길게 눌러 주세요')}>복사</button></li>)}
          <li><div><b>매장 포스터</b><span className="note">QR이 든 A4 한 장이에요</span></div><Link className="btn light" href={`/event/${e.id}/poster`}>열기</Link></li></ul>
        <div className="qr-box"><Qr value={url('poster')} label="매장에 붙일 쿠폰 QR" /></div>
        <a className="btn text go" href={`/e/${e.code}?s=link`} target="_blank" rel="noreferrer">손님이 보는 화면 열어 보기</a>
      </aside>
    </div>
  );
}

/* 5. 자동 발송 */
function SendStep({ e, reload, go }: P) {
  const { connected, kakao, kakaoReady } = useSends();
  const soon = new Date(Date.now() + 10 * 60_000);
  const [when, setWhen] = useState<'now' | 'later'>('later'); const [date, setDate] = useState(kstDate(soon)); const [time, setTime] = useState(timeLabel(soon.toISOString()));
  const [real, setReal] = useState<'off' | 'on'>('off'); const [again, setAgain] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [sure, setSure] = useState(false);
  const act = async (body: object) => { setBusy(true); setError(''); const r = await post('/api/event', { id: e.id, ...body }); await reload(); setBusy(false); if (!r.ok) { setError(r.message); return false; } return true; };
  const book = async () => {
    if (real === 'on' && !sure) { setSure(true); return; }
    if (when === 'later' && (!date || !time)) { setError('날짜와 시각을 골라 주세요'); return; }
    if (await act({ do: 'book', mode: real === 'on' ? 'real' : 'test', sendAt: when === 'now' ? null : new Date(`${date}T${time}:00+09:00`).toISOString() })) { setAgain(false); setSure(false); }
  };
  const s = e.sendStatus; const n = e.n;
  const head = <div className="step-head"><span className="who">시각만 정하면 프로그램이 보내요</span><h1>{s === 'scheduled' ? '예약했어요' : s === 'sending' ? '보내고 있어요' : s === 'done' && !again ? '다 보냈어요' : '언제 보낼까요?'}</h1></div>;
  if (!n.listed) return <>{head}<div className="box"><h2>명단이 아직 없어요</h2><p>명단을 올리면 한 명씩 다른 쿠폰을 보내요. 링크로만 뿌린다면 이 단계는 건너뛰어도 돼요.</p><div className="actions"><button type="button" className="btn" onClick={() => go('people')}>명단 올리기</button><button type="button" className="btn light" onClick={() => go('result')}>결과 보기</button></div></div></>;
  if (s && !again && s !== 'failed') return (
    <>{head}
      <div className="box"><h2>{s === 'scheduled' ? `${dayLabel(e.sendAt!)} ${timeLabel(e.sendAt!)}` : `${num(n.sent)} / ${num(n.listed)}명`}</h2>
        <p>{s === 'scheduled' ? `${num(n.listed)}명에게 ${e.mode === 'test' ? '시험으로 보내요. 손님에게는 나가지 않아요.' : '저절로 나가요. 앱을 닫아도 돼요.'}` : e.mode === 'test' ? '시험이라 손님에게는 나가지 않았어요.' : '채널 친구인 손님의 카카오톡으로 보냈어요.'}</p>
        {s !== 'scheduled' && <div className="track"><i className="f1" style={{ width: `${(n.sent / n.listed) * 100}%` }} /></div>}
        {n.failed > 0 && <p className="note bad">{num(n.failed)}명에게는 두 번 해도 보내지 못했어요.</p>}{n.unknown > 0 && <p className="note warn">{num(n.unknown)}명은 나갔는지 알 수 없어요. 두 번 가지 않게 다시 보내지 않아요.</p>}
        {s === 'done' && e.mode === 'test' && <p className="note">{kakao ? '내 카카오톡 ‘나와의 채팅’으로도 한 통 보냈어요. 손님처럼 열어 보세요.' : kakaoReady ? '카카오로 로그인하면 시험할 때 내 카카오톡으로도 받아 볼 수 있어요.' : ''}</p>}
        <div className="actions">{s === 'scheduled' && <button type="button" className="btn light" disabled={busy} onClick={() => act({ do: 'unbook' })}>예약 취소</button>}{s === 'done' && <><button type="button" className="btn" onClick={() => go('result')}>결과 보기</button>{e.mode === 'test' && <button type="button" className="btn light" onClick={() => setAgain(true)}>다시 보내기</button>}</>}</div></div>
      {error && <p className="note bad" role="alert">{error}</p>}
      {s === 'done' && e.mode === 'test' && !kakao && kakaoReady && <a className="btn text go" href="/api/kakao?talk=1&back=/my">카카오로 로그인하기</a>}
    </>
  );
  return (
    <>{head}
      {s === 'failed' && <p className="tip">{e.sendError === 'LATE' ? '정한 시각에서 30분이 넘게 지나 보내지 않았어요. 때를 다시 정해 주세요.' : '보내지 못했어요. 다시 해 주세요.'}</p>}
      <fieldset className="field"><legend>보내는 때</legend><Pick label="보내는 때" value={when} options={[['now', '지금 바로'], ['later', '날짜 정하기']]} onChange={setWhen} /></fieldset>
      {when === 'later' && <div className="pair"><div className="field"><label htmlFor="s-date">날짜</label><input id="s-date" type="date" min={kstDate(new Date())} max={e.to} value={date} onChange={(x) => setDate(x.target.value)} /></div><div className="field"><label htmlFor="s-time">시각</label><input id="s-time" type="time" value={time} onChange={(x) => setTime(x.target.value)} /></div></div>}
      <fieldset className="field"><legend>실제 손님에게 보내기</legend><Pick label="실제 손님에게 보내기" value={real} options={[['off', '꺼짐', '시험으로만 보내요. 무료예요'], ['on', '켜짐', '손님 카카오톡으로 나가요. 건당 요금이 들어요']]} onChange={(v) => { setReal(v); setSure(false); setError(''); }} /></fieldset>
      {real === 'on' && (connected ? <p className="tip">발송 업체가 연결돼 있어요. 아침 8시부터 저녁 8시 50분까지, 업주 채널의 친구인 손님에게만 나가요. 요금은 발송 업체에 내요.</p> : <div className="tip"><b>발송 업체를 아직 연결하지 않았어요</b><p>보내는 기능은 다 만들어 두었어요. 업체의 키를 넣으면 바로 켜져요.</p><Link href="/my#connect" className="btn light">연결하러 가기</Link></div>)}
      {sure && <p className="note warn" role="alert">{num(n.listed)}명에게 실제로 나가고 요금이 들어요. 한 번 더 누르면 {when === 'now' ? '보내요' : '예약해요'}.</p>}
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="form-foot"><button type="button" className="btn" disabled={busy || (real === 'on' && !connected)} onClick={book}>{busy ? '하고 있어요' : when === 'now' ? `${num(n.listed)}명에게 ${real === 'on' ? '실제로 보내기' : '시험으로 보내기'}` : '예약하기'}</button></div>
    </>
  );
}

/* 6. 결과와 정산 */
function ResultStep({ e, reload }: P) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [ask, setAsk] = useState(false);
  const act = async (body: object) => { setBusy(true); const r = await post('/api/event', { id: e.id, ...body }); if (r.ok) await reload(); setBusy(false); if (!r.ok) toast(r.message); return r.ok; };
  const link = `${SITE}/o/${e.ownerKey}`;
  return (
    <div className="cols ev">
      <div>
        <div className="step-head"><span className="who">프로그램이 세요</span><h1>얼마나 왔나요?</h1></div>
        <Result e={e} />
        <div className="actions gap no-print"><button type="button" className="btn light" disabled={busy} onClick={() => act({ do: 'paid', on: !e.paidAt })}>{e.paidAt ? '입금 확인 취소' : '입금 확인했어요'}</button><button type="button" className="btn light" onClick={() => window.print()}>정산서 인쇄</button></div>
      </div>
      <aside className="stack no-print">
        <section><h2>계산대에서 확인하기</h2><p className="note">손님이 쿠폰을 보여 주면 번호를 넣거나 QR을 찍어요. 가게 휴대폰에 이 주소를 열어 두세요.</p><div className="actions gap"><Link className="btn" href={`/t/${e.till}`}>계산대 열기</Link><button type="button" className="btn light" onClick={async () => toast((await copy(`${SITE}/t/${e.till}`)) ? '계산대 주소를 복사했어요. 가게 사람에게만 알려 주세요' : '복사하지 못했어요')}>주소 복사</button></div></section>
        <section><h2>업주에게 결과 보내기</h2><p className="note">업주는 로그인 없이 결과와 정산서를 봐요.</p><button type="button" className="btn light" onClick={async () => toast((await copy(link)) ? '업주가 볼 주소를 복사했어요' : '복사하지 못했어요')}>주소 복사</button></section>
        {e.mode !== 'real' && <section><h2>{e.demo ? '시험 손님이 들어 있어요' : '손님이 온 것처럼 보기'}</h2><p className="note">{e.demo ? '빼면 직접 해 본 것만 남아요.' : '가짜 손님이 쿠폰을 받고 쓴 결과를 채워 봐요. 언제든 뺄 수 있어요.'}</p><button type="button" className="btn light" disabled={busy} onClick={() => act({ do: 'demo', on: !e.demo })}>{e.demo ? '시험 손님 빼기' : '시험 손님 넣기'}</button></section>}
        <section><h2>행사 지우기</h2>{ask ? <><p className="note warn">쿠폰 {num(e.qty)}장과 결과가 모두 없어지고 되돌릴 수 없어요.{e.n.taken > 0 && ' 이미 받아 간 쿠폰도 쓸 수 없게 돼요.'}</p><div className="actions gap"><button type="button" className="btn light" disabled={busy} onClick={async () => { const r = await post('/api/event', { do: 'delete', id: e.id }); if (r.ok) { router.replace('/'); toast('행사를 지웠어요'); } else toast(r.message); }}>정말 지우기</button><button type="button" className="btn text go" onClick={() => setAsk(false)}>그만두기</button></div></> : <button type="button" className="btn text" onClick={() => setAsk(true)}>이 행사 지우기</button>}</section>
      </aside>
    </div>
  );
}

/** 매장에 붙이는 A4 한 장 */
export function Poster({ id }: { id: string }) {
  const { data: e } = useEvent(id);
  if (!e) return <div className="loading" role="status"><span className="sr">불러오는 중</span><i /><i /></div>;
  if (!e.approvedAt) return <div className="empty"><b>승인한 뒤에 만들 수 있어요</b><p><Link href={`/event/${id}`}>행사로 돌아가기</Link></p></div>;
  return (
    <>
      <div className="no-print"><Link href={`/event/${id}?step=people`} className="back"><ChevronLeft size={20} aria-hidden />명단·링크</Link><div className="page-head"><h1>매장 포스터</h1><button type="button" className="btn" onClick={() => window.print()}>인쇄하기</button></div></div>
      <article className="poster">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/art/${e.code}?v=${e.rev}`} alt={`${e.shop} ${title(e)}`} width={720} height={720} /><div><Qr value={`${SITE}/e/${e.code}?s=poster`} label="쿠폰 받는 QR" /><p><b>휴대폰 카메라로 찍으면 {e.need ? '적립 쿠폰을' : '쿠폰을'} 받아요</b>{cond(e)}<br />{days(e)}<br />먼저 받는 {num(e.qty)}분까지</p></div></article>
    </>
  );
}
