// 진짜 규칙으로 시험하는 DB 문. bash ../db/up.sh 뒤에 켜고 SUPABASE_URL=http://localhost:4011 로 앱을 켠다.
import http from 'node:http';
import pg from 'pg';
const db = new pg.Pool({ connectionString: 'postgres://postgres@localhost:5499/postgres' });
pg.types.setTypeParser(1700, Number);
http.createServer(async (q, r) => {
  let b = ''; for await (const x of q) b += x;
  const send = (s, v) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(v)); };
  if (q.url === '/sql') { try { return send(200, (await db.query(b)).rows ?? []); } catch (e) { return send(400, { message: e.message }); } }
  const name = q.url.split('/').pop(); if (!/^dangoltalk_[a-z_]+$/.test(name)) return send(404, {});
  const args = Object.entries(JSON.parse(b || '{}'));
  const c = await db.connect();
  try {
    // 앱과 같은 권한(anon)으로 부른다. 함수 밖의 표에는 손댈 수 없다
    await c.query('begin; set local role anon');
    const val = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v);
    const { rows } = await c.query(`select public.${name}(${args.map(([k], i) => `${k} => $${i + 1}`).join(',')}) v`, args.map(([, v]) => val(v)));
    await c.query('commit'); send(200, rows[0].v === '' ? null : rows[0].v);
  } catch (e) { await c.query('rollback'); send(400, { message: e.message }); } finally { c.release(); }
}).listen(4011);
