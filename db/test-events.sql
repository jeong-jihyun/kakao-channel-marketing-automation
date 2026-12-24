-- 쿠폰 행사 규칙 시험. bash db/up.sh 뒤 돌린다. 하나라도 틀리면 멈춘다.
create function pg_temp.err(q text) returns text language plpgsql as $$ declare e text; begin execute q; return 'OK'; exception when others then get stacked diagnostics e = message_text; return e; end $$;
do $$
declare a text := dangoltalk_open(); b text := dangoltalk_open(); id uuid; r jsonb; o jsonb; j jsonb; k text; key text; n text; till text; sec text; h text := gen_random_uuid()::text; x text;
  ord jsonb := jsonb_build_object('shop','행복분식','kind','won','val',2000,'gift','','cap',0,'min',10000,'qty',20,'from',dangoltalk.today(),'to',dangoltalk.today()+14);
begin
  -- 주문
  assert pg_temp.err(format('select dangoltalk_ev_put(%L,null,%L)',a,ord||'{"qty":0}')) = 'BAD_ORDER';
  assert pg_temp.err(format('select dangoltalk_ev_put(%L,null,%L)',a,ord||'{"kind":"pct","val":200}')) = 'BAD_ORDER';
  id := dangoltalk_ev_put(a,null,ord);
  assert pg_temp.err(format('select dangoltalk_ev_get(%L,%L)',b,id)) = 'NO_EVENT', '남의 행사가 보임';
  -- 승인 전에는 손님 화면이 없다
  r := dangoltalk_ev_get(a,id); k := r->>'code';
  assert dangoltalk_ev_page(k) is null and pg_temp.err(format('select dangoltalk_ev_take(%L,%L,null)',k,h)) = 'NO_COUPON';
  assert pg_temp.err(format('select dangoltalk_ev_approve(%L,%L)',a,id)) = 'NO_ART';
  perform dangoltalk_ev_art(a,id,encode('abc','base64'),'{"tpl":"plain"}','어서 오세요'); perform dangoltalk_ev_fee(a,id,'each');
  assert dangoltalk_ev_image(k) = 'YWJj';
  -- 업주가 보던 사이에 바뀌면 다시 보게 한다
  o := dangoltalk_ev_owner(r->>'ownerKey'); assert (o->>'feeAmount')::int = 1000 and o->>'till' is null and o->>'ownerKey' is null;
  perform dangoltalk_ev_put(a,id,ord||'{"min":12000}'); assert (dangoltalk_ev_get(a,id)->>'art')::boolean, '그림은 그대로';
  assert pg_temp.err(format('select dangoltalk_ev_owner_approve(%L,%s)',r->>'ownerKey',o->>'rev')) = 'CHANGED';
  perform dangoltalk_ev_owner_approve(r->>'ownerKey',(dangoltalk_ev_owner(r->>'ownerKey')->>'rev')::int);
  assert (select count(distinct number) from dangoltalk.tickets) = 20;
  assert pg_temp.err(format('select dangoltalk_ev_put(%L,%L,%L)',a,id,ord)) = 'APPROVED';
  -- 명단
  j := dangoltalk_ev_people(a,id,array['01000001001','01000001002','01000001001','0100000','01000001003']);
  assert j = '{"ok":3,"bad":1,"dup":1,"stop":0,"over":0}', j::text;
  assert not exists (select 1 from dangoltalk.tickets where position(convert_to('01000001','utf8') in phone) > 0), '번호가 그대로 보임';
  j := dangoltalk_ev_people(a,id,(select array_agg('0100000'||lpad(g::text,4,'0')) from generate_series(1,25) g)); assert (j->>'ok')::int = 20 and (j->>'over')::int = 5, j::text;
  j := dangoltalk_ev_people(a,id,array['01000001001','01000001002','01000001003']); assert (select count(*) from dangoltalk.tickets where listed) = 3;
  -- 시험 발송
  assert pg_temp.err(format('select dangoltalk_ev_book(%L,%L,%L,null)',a,id,'real')) = 'NOT_CONNECTED';
  perform dangoltalk_ev_book(a,id,'test',now()+interval '1 hour'); perform dangoltalk.tick(); assert dangoltalk_ev_get(a,id)->>'sendStatus' = 'scheduled';
  assert pg_temp.err(format('select dangoltalk_ev_people(%L,%L,array[%L])',a,id,'01000001001')) = 'ALREADY';
  perform dangoltalk_ev_unbook(a,id); perform dangoltalk_ev_book(a,id,'test',null);
  r := dangoltalk_ev_get(a,id); assert r->>'sendStatus' = 'done' and (r->'n'->>'sent')::int = 3, r::text;
  -- 진짜 발송: 한 번 실패하면 다시, 모르는 것은 다시 보내지 않는다
  perform dangoltalk_connect(a,'{"accessKey":"x"}','abcd');
  create or replace function dangoltalk.in_window(t timestamptz) returns boolean language sql immutable as 'select true';
  perform dangoltalk_ev_book(a,id,'real',null); select decrypted_secret into sec from vault.decrypted_secrets where name='dangoltalk_dispatch';
  assert pg_temp.err('select dangoltalk_ev_claim(repeat(''0'',64))') = 'FORBIDDEN';
  j := dangoltalk_ev_claim(sec); assert jsonb_array_length(j->'people') = 3 and j->'people'->0->>'phone' like '0100000100_', j::text;
  assert dangoltalk_ev_claim(sec) is null, '두 번 집힘';
  perform dangoltalk_ev_sent(sec,array[(j->'people'->0->>'id')::uuid],'sent',null); perform dangoltalk_ev_sent(sec,array[(j->'people'->1->>'id')::uuid],'unknown','x'); perform dangoltalk_ev_sent(sec,array[(j->'people'->2->>'id')::uuid],'failed','x');
  o := dangoltalk_ev_claim(sec); assert jsonb_array_length(o->'people') = 1 and o->'people'->0->>'id' = j->'people'->2->>'id', '실패만 다시';
  perform dangoltalk_ev_sent(sec,array[(o->'people'->0->>'id')::uuid],'failed','x'); assert dangoltalk_ev_get(a,id)->>'sendStatus' = 'done';
  assert pg_temp.err(format('select dangoltalk_ev_book(%L,%L,%L,null)',a,id,'real')) = 'ALREADY';
  -- 손님: 내 링크는 늘 같은 번호, 함께 쓰는 링크는 기기마다 하나
  key := j->'people'->0->>'key'; n := dangoltalk_ev_take(key,h,null)->>'number'; assert dangoltalk_ev_take(key,gen_random_uuid()::text,null)->>'number' = n;
  x := dangoltalk_ev_take(k,h,'poster')->>'number'; assert x <> n and dangoltalk_ev_take(k,h,'talk')->>'number' = x;
  for i in 1..16 loop perform dangoltalk_ev_take(k,gen_random_uuid()::text,'talk'); end loop;
  assert pg_temp.err(format('select dangoltalk_ev_take(%L,%L,null)',k,gen_random_uuid())) = 'SOLD_OUT', '장수보다 더 나감';
  -- 계산대
  till := dangoltalk_ev_get(a,id)->>'till';
  assert dangoltalk_ev_check(till,'00000000')->>'state' = 'none' and dangoltalk_ev_check(till,n)->>'state' = 'ok';
  assert pg_temp.err(format('select dangoltalk_ev_use(%L,%L,9000)',till,n)) = 'UNDER_MIN';
  o := dangoltalk_ev_use(till,n,15000); assert (o->>'due')::int = 13000, o::text;
  assert pg_temp.err(format('select dangoltalk_ev_use(%L,%L,15000)',till,n)) = 'USED' and dangoltalk_ev_check(till,n)->>'state' = 'used';
  assert dangoltalk_ev_unuse(till,n); perform dangoltalk_ev_use(till,n,15000);
  r := dangoltalk_ev_get(a,id); assert (r->'n'->>'sales')::int = 13000 and (r->'n'->>'off')::int = 2000 and (r->>'feeAmount')::int = 1000, r::text;
  assert (r->'by')::text like '%poster%';
  for i in 1..29 loop perform dangoltalk_ev_check(till,'00000000'); end loop; assert pg_temp.err(format('select dangoltalk_ev_check(%L,%L)',till,n)) = 'LOCKED', '번호 찍어 맞히기를 막지 못함';
  -- 수신 거부한 손님은 다음 명단에서 빠진다
  perform dangoltalk_ev_stop(key); id := dangoltalk_ev_put(a,null,ord||'{"kind":"pct","val":10,"cap":3000}'); perform dangoltalk_ev_art(a,id,'YWJj','{}',''); perform dangoltalk_ev_approve(a,id);
  j := dangoltalk_ev_people(a,id,array['01000001001','01000001002','01000001003']); assert (j->>'stop')::int = 1, j::text;
  -- 시험 손님은 넣고 뺄 수 있다
  perform dangoltalk_ev_demo(a,id,true); r := dangoltalk_ev_get(a,id); assert (r->'n'->>'used')::int > 0 and (r->'n'->>'off')::int <= 3000*(r->'n'->>'used')::int, r::text;
  perform dangoltalk_ev_demo(a,id,false); assert (dangoltalk_ev_get(a,id)->'n'->>'taken')::int = 0;
  perform dangoltalk_ev_delete(a,id);
  -- 로그인하면 행사도 따라온다. 끝나고 30일이 지나면 번호를 지운다
  x := dangoltalk_login(b,repeat('ab',32),null); x := dangoltalk_login(a,repeat('ab',32),null); assert jsonb_array_length(dangoltalk_ev_list(x)->'events') = 1;
  update dangoltalk.events set from_on = current_date-60, to_on = current_date-31; perform dangoltalk.clean(); assert not exists (select 1 from dangoltalk.tickets where phone is not null);
  raise notice '행사 규칙 시험 통과';
end $$;
-- 10,000장도 3초 안에
do $$ declare a text := dangoltalk_open(); id uuid; t timestamptz := clock_timestamp(); begin
  id := dangoltalk_ev_put(a,null,jsonb_build_object('shop','큰가게','kind','gift','val',0,'gift','커피','cap',0,'min',0,'qty',10000,'from',dangoltalk.today(),'to',dangoltalk.today()));
  perform dangoltalk_ev_art(a,id,'YWJj','{}',''); perform dangoltalk_ev_approve(a,id); raise notice '번호 1만 개 %', clock_timestamp()-t; t := clock_timestamp();
  perform dangoltalk_ev_people(a,id,(select array_agg('010'||lpad(g::text,8,'0')) from generate_series(1,10000) g)); raise notice '명단 1만 명 %', clock_timestamp()-t;
end $$;
