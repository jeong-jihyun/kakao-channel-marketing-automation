-- 적립식 쿠폰 규칙 시험. bash db/up.sh 뒤 돌린다
create function pg_temp.err(q text) returns text language plpgsql as $$ declare e text; begin execute q; return 'OK'; exception when others then get stacked diagnostics e = message_text; return e; end $$;
create function pg_temp.back(n text) returns void language sql as $$ update dangoltalk.tickets set stamps = array(select s - interval '1 day' from unnest(stamps) s order by s) where number=n $$;
do $$
declare a text := dangoltalk_open(); id uuid; r jsonb; j jsonb; k text; n text; till text; h text := gen_random_uuid()::text; key text;
  ord jsonb := jsonb_build_object('shop','행복카페','kind','gift','val',0,'gift','커피 1잔','cap',0,'min',4000,'qty',50,'need',3,'from',dangoltalk.today(),'to',dangoltalk.today()+90);
begin
  assert pg_temp.err(format('select dangoltalk_ev_put(%L,null,%L)',a,ord||'{"need":1}')) = 'BAD_ORDER' and pg_temp.err(format('select dangoltalk_ev_put(%L,null,%L)',a,ord||'{"need":21}')) = 'BAD_ORDER';
  id := dangoltalk_ev_put(a,null,ord); perform dangoltalk_ev_art(a,id,'YWJj','{}','');
  perform dangoltalk_ev_put(a,id,ord||'{"need":4}'); assert not (dangoltalk_ev_get(a,id)->>'art')::boolean, '횟수가 바뀌면 그림을 다시';
  perform dangoltalk_ev_put(a,id,ord); perform dangoltalk_ev_art(a,id,'YWJj','{}',''); perform dangoltalk_ev_approve(a,id);
  r := dangoltalk_ev_get(a,id); k := r->>'code'; till := r->>'till'; assert (r->>'need')::int = 3 and (dangoltalk_ev_page(k)->>'need')::int = 3;
  j := dangoltalk_ev_take(k,h,'poster'); n := j->>'number'; key := j->>'key'; assert (j->>'stamps')::int = 0;
  -- 자기 주소로 다른 기기에서 열어도 같은 카드. 아직 안 받은 카드의 주소로는 열 수 없다
  assert dangoltalk_ev_take(key,gen_random_uuid()::text,null)->>'number' = n and (dangoltalk_ev_page(key)->>'taken')::boolean and not (dangoltalk_ev_page(key)->>'mine')::boolean;
  assert dangoltalk_ev_page((select t.key from dangoltalk.tickets t where taken_at is null limit 1)) is null;
  -- 도장: 한 번에 하나, 다 모으기 전에는 쓸 수 없다
  assert dangoltalk_ev_check(till,n)->>'state' = 'stamp' and pg_temp.err(format('select dangoltalk_ev_use(%L,%L,5000)',till,n)) = 'NOT_FULL';
  assert (dangoltalk_ev_stamp(till,n)->>'stamps')::int = 1 and pg_temp.err(format('select dangoltalk_ev_stamp(%L,%L)',till,n)) = 'JUST' and (dangoltalk_ev_check(till,n)->>'just')::boolean;
  assert dangoltalk_ev_unstamp(till,n) and (dangoltalk_ev_check(till,n)->>'stamps')::int = 0 and not dangoltalk_ev_unstamp(till,n);
  for i in 1..3 loop j := dangoltalk_ev_stamp(till,n); assert (j->>'stamps')::int = i, j::text; if i < 3 then perform pg_temp.back(n); end if; end loop;
  assert dangoltalk_ev_check(till,n)->>'state' = 'ok' and pg_temp.err(format('select dangoltalk_ev_stamp(%L,%L)',till,n)) = 'FULL';
  r := dangoltalk_ev_get(a,id)->'n'; assert (r->>'stamps')::int = 3 and (r->>'started')::int = 1 and (r->>'full')::int = 1, r::text;
  -- 무료 쿠폰은 산 것이 없어도 쓴다. 쓰면 끝이고, 한 사람은 새 카드를 받지 못한다
  assert dangoltalk_ev_use(till,n,0)->>'gift' = '커피 1잔' and pg_temp.err(format('select dangoltalk_ev_stamp(%L,%L)',till,n)) = 'USED' and not dangoltalk_ev_unstamp(till,n);
  assert dangoltalk_ev_take(k,h,'talk')->>'number' = n and dangoltalk_ev_take(k,h,'talk')->>'usedAt' is not null;
  assert dangoltalk_ev_unuse(till,n) and dangoltalk_ev_check(till,n)->>'state' = 'ok';
  assert pg_temp.err(format('select dangoltalk_ev_stamp(%L,%L)',till,(select number from dangoltalk.tickets where taken_at is null limit 1))) = 'NO_COUPON';
  -- 시험 손님을 넣고 빼면 진짜 도장만 남는다
  perform dangoltalk_ev_demo(a,id,true); r := dangoltalk_ev_get(a,id)->'n'; assert (r->>'full')::int > (r->>'used')::int and (r->>'used')::int > 0 and (r->>'started')::int > (r->>'full')::int, r::text;
  perform dangoltalk_ev_demo(a,id,false); r := dangoltalk_ev_get(a,id)->'n'; assert (r->>'stamps')::int = 3 and (r->>'taken')::int = 1, r::text;
  -- 한 번 오면 쓰는 쿠폰은 전과 같다
  id := dangoltalk_ev_put(a,null,(ord-'need')||'{"min":0}'); perform dangoltalk_ev_art(a,id,'YWJj','{}',''); perform dangoltalk_ev_approve(a,id);
  n := dangoltalk_ev_take(dangoltalk_ev_get(a,id)->>'code',h,null)->>'number'; assert dangoltalk_ev_check(till,n)->>'state' = 'ok' and pg_temp.err(format('select dangoltalk_ev_stamp(%L,%L)',till,n)) = 'FULL' and pg_temp.err(format('select dangoltalk_ev_use(%L,%L,0)',till,n)) = 'BAD_PAY';
  update dangoltalk.events set from_on=current_date-9, to_on=current_date-2; assert pg_temp.err(format('select dangoltalk_ev_stamp(%L,%L)',till,n)) = 'EXPIRED';
  raise notice '적립 규칙 시험 통과';
end $$;
