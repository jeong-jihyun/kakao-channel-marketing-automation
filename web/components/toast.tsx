'use client';
import { useEffect, useState } from 'react';

const EVENT = 'dangoltalk:toast';
interface Toast { message: string; action?: { label: string; run: () => void } }
export const toast = (message: string, action?: Toast['action']) => window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { message, action } }));

export function ToastHost() {
  const [now, setMessage] = useState<Toast>({ message: '' });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => {
      setMessage((e as CustomEvent<Toast>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage({ message: '' }), (e as CustomEvent<Toast>).detail.action ? 6000 : 2800);
    };
    window.addEventListener(EVENT, show);
    return () => { window.removeEventListener(EVENT, show); clearTimeout(timer); };
  }, []);
  return <div className="toast" data-on={now.message !== ''} role="status" aria-live="polite">
    {now.message}
    {now.action && <button type="button" onClick={() => { now.action!.run(); setMessage({ message: '' }); }}>{now.action.label}</button>}
  </div>;
}
