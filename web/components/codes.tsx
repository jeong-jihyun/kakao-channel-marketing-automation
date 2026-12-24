'use client';
import { useEffect, useRef } from 'react';
import qrcode from 'qrcode-generator';

export function Qr({ value, label }: { value: string; label: string }) {
  const q = qrcode(0, 'M'); q.addData(value); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  return <svg className="qr" viewBox={`0 0 ${n + 6} ${n + 6}`} role="img" aria-label={label} shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${n + 6}v${n + 6}H0z`} /><path d={d} /></svg>;
}
export function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => { let on = true; void import('jsbarcode').then(({ default: bar }) => { if (on && ref.current) bar(ref.current, value, { format: 'CODE128', displayValue: false, height: 54, width: 2, margin: 10 }); }); return () => { on = false; }; }, [value]);
  return <svg ref={ref} className="barcode" role="img" aria-label="쿠폰 바코드" />;
}
export const spaced = (n: string) => `${n.slice(0, 4)} ${n.slice(4)}`;
