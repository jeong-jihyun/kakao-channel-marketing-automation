'use client';
import { useState } from 'react';
import { connect, disconnect, useSends } from '@/lib/sends';
import { toast } from './toast';

const FIELDS = [['accessKey', '액세스 키'], ['secretKey', '시크릿 키'], ['senderKey', '카카오 채널 프로필 키']] as const;
const EMPTY = { accessKey: '', secretKey: '', senderKey: '' };

export function Connect() {
  const { connected, ready } = useSends();
  const [open, setOpen] = useState(false);
  const [keys, setKeys] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.values(keys).some((v) => v.trim().length < 8)) { setError('세 칸을 모두 채워 주세요'); return; }
    setBusy(true); setError('');
    const fail = await connect(keys);
    setBusy(false);
    if (fail) { setError(fail); return; }
    setKeys(EMPTY); setOpen(false); toast('발송을 연결했어요');
  };
  const off = async () => { setBusy(true); const fail = await disconnect(); setBusy(false); toast(fail ?? '연결을 끊었어요'); };
  return (
    <section className="panel" id="connect">
      <h2>자동 발송 연결</h2>
      {connected ? <><p>연결됐어요. 채널 프로필 키 끝자리는 {connected}예요.</p><button type="button" className="btn light" disabled={busy} onClick={off}>연결 끊기</button></> : (
        <>
          <p>{ready ? '아직 연결하지 않았어요. ' : ''}카카오 광고 메시지는 카카오가 정한 업체를 통해서만 자동으로 보낼 수 있어요. 단골톡은 샌드고와 연결해요.</p>
          <p>샌드고 기업 계정과 카카오 비즈니스 채널이 있어야 하고, 건당 요금은 샌드고에 직접 내요. 연결 전에도 시험 발송은 무료로 할 수 있어요.</p>
          {!open ? <div className="actions gap"><button type="button" className="btn light" onClick={() => setOpen(true)}>키 넣기</button><a className="btn text brown" href="https://sendgo.io/applications/overview" target="_blank" rel="noreferrer">샌드고 안내 보기</a></div> : (
            <form onSubmit={submit} autoComplete="off">
              {FIELDS.map(([k, label]) => (
                <div className="field" key={k}><label htmlFor={`k-${k}`}>{label}</label>
                  <input id={`k-${k}`} type="password" autoComplete="off" maxLength={300} value={keys[k]} onChange={(e) => setKeys({ ...keys, [k]: e.target.value })} /></div>
              ))}
              {error && <p role="alert" className="note bad" style={{ marginTop: 14 }}>{error}</p>}
              <div className="actions gap"><button className="btn" type="submit" disabled={busy}>{busy ? '확인하고 있어요' : '연결하기'}</button><button className="btn light" type="button" onClick={() => { setOpen(false); setKeys(EMPTY); setError(''); }}>닫기</button></div>
              <p><small>키는 이 기기에 남기지 않고 서버 금고에 잠가 둬요.</small></p>
            </form>
          )}
        </>
      )}
    </section>
  );
}
