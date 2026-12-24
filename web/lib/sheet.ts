// 엑셀(.xlsx)과 CSV를 이 기기에서 읽는다. 파일은 서버로 올라가지 않는다.
const xml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');

async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, string>> {
  const v = new DataView(buf); const u = new Uint8Array(buf); const out = new Map<string, string>();
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('ZIP');
  let p = v.getUint32(end + 16, true); let total = 0;
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + n));
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!want(name)) continue;
    if ((total += full) > 80_000_000) throw new Error('BIG');
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const raw = u.slice(start, start + size);
    out.set(name, method === 0 ? new TextDecoder().decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
  }
  return out;
}

export async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const texts = (s: string) => [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => xml(m[1])).join('');
  const shared = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const rows: string[][] = [];
  for (const name of [...files.keys()].filter((n) => n.includes('worksheets')).sort()) {
    for (const r of files.get(name)!.matchAll(/<row[\s>][\s\S]*?<\/row>/g)) {
      rows.push([...r[0].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, attr = '', body = '']) => {
        if (attr.includes('t="inlineStr"')) return texts(body);
        const val = xml(body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? '');
        if (attr.includes('t="s"')) return shared[+val] ?? '';
        return /^\d(\.\d+)?E\+?\d+$/i.test(val) ? String(Math.round(+val)) : val; // 1.012345678E9 꼴
      }));
    }
  }
  return rows;
}
export function readText(buf: ArrayBuffer | string): string[][] {
  let s: string;
  if (typeof buf === 'string') s = buf;
  else { try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('euc-kr').decode(buf); } } // 한국어 엑셀이 저장한 CSV
  return s.split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, '')));
}
export async function readSheet(file: File): Promise<string[][]> {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) return readXlsx(buf);
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error('XLS');
  return readText(buf);
}
