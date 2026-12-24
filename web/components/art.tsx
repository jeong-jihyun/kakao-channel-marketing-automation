'use client';
import { useEffect, useRef } from 'react';
import { draw, loadFont, type ArtInput } from '@/lib/art';
import { benefit } from '@/lib/event';

export function Art({ input, label }: { input: ArtInput; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { tpl, color, head, shop, kind, val, gift, need, photo, logo } = input;
  useEffect(() => {
    let on = true; const a = { tpl, color, head, shop, kind, val, gift, need, photo, logo };
    void loadFont(`${head}${shop}${benefit(a)}`).then(() => { if (on && ref.current) draw(ref.current, a); });
    return () => { on = false; };
  }, [tpl, color, head, shop, kind, val, gift, need, photo, logo]);
  return <canvas ref={ref} width={720} height={720} className="art" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
