-- DB 규칙 시험. 빈 로컬 DB에 1~4번을 올린 뒤 돌린다. 하나라도 틀리면 멈춘다.
do $$
declare a text; b text; c text; x text; y text; s uuid; r jsonb; n text; o text := repeat('ab',32); o2 text := repeat('cd',32); e text;
begin
  -- 1. 기기 둘이 각자 보내고 같은 카카오로 로그인하면 한 가게가 된다
  a := dangoltalk_open(); b := dangoltalk_open();
  s := dangoltalk_book(a,'m1','test','ad','제목','내용',null,'가게','커피 무료',14);
  perform dangoltalk_book(b,'m2','test','ad','제목2','내용',null,'가게','빵 무료',14);
  x := dangoltalk_login(a,o,'refresh-1'); y := dangoltalk_login(b,o,'refresh-2');
  assert jsonb_array_length(dangoltalk_status(x)->'sends') = 2, '합쳐지지 않음';
  assert dangoltalk_status(x) = dangoltalk_status(y), '두 기기가 다름';
  assert (dangoltalk_status(y)->>'kakao')::boolean and (select count(*) from vault.secrets where name like 'dangoltalk_k_%') = 1, '카카오 열쇠가 남음';
  -- 2. 로그인 전 표로는 더 들어갈 수 없다
  begin perform dangoltalk_status(a); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'NO_SHOP', e; end;
  -- 3. 옮긴 메시지의 쿠폰도 쓸 수 있다
  select code into n from dangoltalk.sends where id = s;
  r := dangoltalk_take(n, gen_random_uuid()::text); perform dangoltalk_use(y, r->>'number', 5000);
  begin perform dangoltalk_use(x, r->>'number', 1); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'USED', e; end;
  -- 4. 다른 사람은 내 쿠폰과 기록을 볼 수 없다
  c := dangoltalk_login(null,o2,null);
  assert jsonb_array_length(dangoltalk_status(c)->'sends') = 0, '남의 기록이 보임';
  begin perform dangoltalk_unuse(c, r->>'number'); assert not dangoltalk_unuse(c, r->>'number'), '남의 쿠폰을 되돌림'; end;
  -- 5. 저장: 늦은 기기는 덮어쓰지 못한다
  assert (dangoltalk_load(x)->>'rev')::int = 0 and dangoltalk_load(x)->'data' = 'null'::jsonb, '처음 값';
  assert dangoltalk_save(x,'{"messages":[1]}',0) = 1, '저장';
  begin perform dangoltalk_save(y,'{"messages":[2]}',0); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'CONFLICT', e; end;
  assert dangoltalk_load(y)->'data'->'messages' = '[1]'::jsonb, '다른 기기에서 읽기';
  assert dangoltalk_load(x)->>'acct' = dangoltalk_load(y)->>'acct' and dangoltalk_load(x)->>'acct' <> dangoltalk_load(c)->>'acct', '계정 구분';
  -- 6. 로그인하지 않으면 서버에 저장하지 않는다
  b := dangoltalk_open(); assert dangoltalk_load(b) is null, '로그인 전 읽기';
  begin perform dangoltalk_save(b,'{}',0); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'CONFLICT', e; end;
  -- 7. 같은 메시지가 양쪽에 예약돼 있으면 하나만 남는다
  perform dangoltalk_book(b,'m9','test','ad','제','내',now()+interval '1 day','가',null,14);
  perform dangoltalk_book(x,'m9','test','ad','제','내',now()+interval '1 day','가',null,14);
  perform dangoltalk_login(b,o,null);
  assert (select count(*) from dangoltalk.sends where message_id='m9' and status='scheduled') = 1, '예약이 둘';
  -- 8. 로그아웃한 표는 못 쓴다. 다른 기기는 그대로다
  perform dangoltalk_logout(x); perform dangoltalk_status(y);
  begin perform dangoltalk_status(x); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'NO_SHOP', e; end;
  -- 9. 손님에게 가는 광고는 밤에 예약할 수 없고, 발송 연결이 있어야 한다
  begin perform dangoltalk_book(y,'n1','real','ad','제','내',now()+interval '1 day','가',null,14); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'NOT_CONNECTED', e; end;
  perform dangoltalk_connect(y,'{"accessKey":"a"}','abcd');
  begin perform dangoltalk_book(y,'n1','real','ad','제','내',((now() at time zone 'Asia/Seoul')::date + 1 + time '21:00') at time zone 'Asia/Seoul','가',null,14); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'CLOSED_TIME', e; end;
  assert dangoltalk.in_window('2026-12-24 08:00+09') and dangoltalk.in_window('2026-12-24 20:50+09') and not dangoltalk.in_window('2026-12-24 07:59+09') and not dangoltalk.in_window('2026-12-24 20:51+09'), '발송 시간 경계';
  -- 10. 한 번 집은 발송은 다시 집지 않는다. 30분 늦은 것은 보내지 않는다
  perform dangoltalk_book(y,'k1','me','ad','제','내',null,'가','쿠폰',14);
  select decrypted_secret into n from vault.decrypted_secrets where name='dangoltalk_dispatch';
  assert jsonb_array_length(dangoltalk_claim(n)) = 1 and jsonb_array_length(dangoltalk_claim(n)) = 0, '두 번 집음';
  begin perform dangoltalk_claim('x'); raise exception 'BAD'; exception when others then get stacked diagnostics e = message_text; assert e = 'FORBIDDEN', e; end;
  perform dangoltalk_book(y,'k2','me','ad','제','내',now()+interval '1 hour','가',null,14);
  update dangoltalk.sends set send_at = now() - interval '31 minutes' where message_id='k2'; perform dangoltalk.tick();
  assert (select error from dangoltalk.sends where message_id='k2') = 'LATE', '늦은 발송';
  perform dangoltalk.clean();
  raise notice 'DB 규칙 시험 통과';
end $$;
-- 밖에서 표를 직접 볼 수 없다
set role anon;
do $$ begin perform 1 from dangoltalk.shops; raise exception 'OPEN'; exception when insufficient_privilege then raise notice '표 잠김 확인'; end $$;
do $$ begin perform dangoltalk.shop_of('x'); raise exception 'OPEN'; exception when insufficient_privilege then raise notice '함수 잠김 확인'; end $$;
