'use client';
import { CircleAlert, CircleCheck, CircleHelp, Clock, PencilLine, Send } from 'lucide-react';
import type { ConsentStatus } from '@/lib/core';
import type { MessageState } from '@/lib/types';

type Tone = 'ok' | 'warn' | 'bad' | 'plain' | 'sent';
const ICONS = { ok: CircleCheck, warn: Clock, bad: CircleAlert, plain: PencilLine, sent: Send };

export function Badge({ tone, children, unknown }: { tone: Tone; children: React.ReactNode; unknown?: boolean }) {
  const Icon = unknown ? CircleHelp : ICONS[tone];
  return <span className={`badge ${tone}`}><Icon size={14} strokeWidth={2.4} aria-hidden />{children}</span>;
}

const STATE: Record<MessageState, [Tone, string]> = {
  draft: ['plain', '쓰는 중'],
  needs_check: ['bad', '점검 필요'],
  ready: ['ok', '보낼 준비 됨'],
  sent: ['sent', '보냄'],
};
export const StateBadge = ({ state }: { state: MessageState }) => <Badge tone={STATE[state][0]}>{STATE[state][1]}</Badge>;

const CONSENT: Record<ConsentStatus, [Tone, string]> = {
  ok: ['ok', '확인됨'], due: ['warn', '곧 다시 확인'], overdue: ['bad', '기한 지남'], unknown: ['bad', '미확인'],
};
export const ConsentBadge = ({ status }: { status: ConsentStatus }) =>
  <Badge tone={CONSENT[status][0]} unknown={status === 'unknown'}>{CONSENT[status][1]}</Badge>;

export function PageHead({ title, children, action, art }: { title: string; children?: React.ReactNode; action?: React.ReactNode; /** 메뉴 첫 화면의 그림: public/title 의 파일 이름 */ art?: 'coupon' | 'till' | 'news' | 'my' }) {
  // 그림은 꾸밈이라 화면 읽기 프로그램에는 읽히지 않는다
  // eslint-disable-next-line @next/next/no-img-element
  if (art) return <div className="page-head with-art"><div><h1>{title}</h1>{children && <p>{children}</p>}{action}</div><img src={`/title/${art}.webp`} alt="" width={570} height={350} /></div>;
  return <div className="page-head"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{action}</div>;
}

export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="empty"><b>{title}</b><p>{children}</p></div>;
}

export function Segment<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="segment" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}
