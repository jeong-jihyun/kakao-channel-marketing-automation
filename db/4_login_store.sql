-- 카카오 로그인으로 가게를 찾고, 기록을 서버에 저장한다
alter table dangoltalk.shops add column owner text unique check (owner ~ '^[0-9a-f]{64}$'),
  add column data jsonb, add column rev int not null default 0;
create table dangoltalk.sessions (
  token_hash bytea primary key,
  shop_id uuid not null references dangoltalk.shops(id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index on dangoltalk.sessions(shop_id);
alter table dangoltalk.sessions enable row level security;
revoke all on dangoltalk.sessions from public, anon, authenticated;

create or replace function dangoltalk.shop_of(p_token text) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid; h bytea;
begin
  if p_token is null or length(p_token) <> 64 then raise exception 'NO_SHOP'; end if;
  h := extensions.digest(p_token,'sha256');
  update dangoltalk.sessions set seen_at = now() where token_hash = h returning shop_id into v;
  -- 로그인한 가게는 로그인 표(sessions)로만 들어갈 수 있다
  if v is null then select id into v from dangoltalk.shops where token_hash = h and owner is null; end if;
  if v is null then raise exception 'NO_SHOP'; end if;
  update dangoltalk.shops set seen_at = now() where id = v;
  return v;
end $$;

-- p_owner 는 서버만 아는 비밀로 만든 값이라 밖에서 맞힐 수 없다
create function public.dangoltalk_login(p_token text, p_owner text, p_refresh text) returns text language plpgsql security definer set search_path to '' as $$
declare cur uuid; s uuid; old uuid; t text := encode(extensions.gen_random_bytes(32),'hex');
begin
  if p_owner is null or p_owner !~ '^[0-9a-f]{64}$' or length(p_refresh) > 2000 then raise exception 'BAD_KEY'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner, 0));
  begin cur := dangoltalk.shop_of(p_token); exception when raise_exception then cur := null; end;
  if cur is not null and (select owner from dangoltalk.shops where id = cur) is not null then
    -- 이미 로그인한 기기: 이번 로그인 표로 바꾼다
    delete from dangoltalk.sessions where token_hash = extensions.digest(p_token,'sha256');
    cur := null;
  end if;
  select id into s from dangoltalk.shops where owner = p_owner for update;
  if s is null then
    s := cur;
    if s is null then
      insert into dangoltalk.shops(token_hash) values (extensions.gen_random_bytes(32)) returning id into s;
    end if;
    update dangoltalk.shops set owner = p_owner where id = s;
  elsif cur is not null then
    -- 로그인 전에 이 기기에서 보낸 것을 내 가게로 옮긴다. 같은 메시지가 양쪽에 예약돼 있으면 이 기기 것을 취소한다
    update dangoltalk.sends a set status = 'cancelled', finished_at = now() where shop_id = cur and status = 'scheduled'
      and exists (select 1 from dangoltalk.sends b where b.shop_id = s and b.message_id = a.message_id and b.status in ('scheduled','sending'));
    update dangoltalk.sends d set shop_id = s where shop_id = cur and status <> 'sending'
      and not exists (select 1 from dangoltalk.coupons c join dangoltalk.coupons k on k.shop_id = s and k.number = c.number where c.send_id = d.id);
    update dangoltalk.coupons c set shop_id = s from dangoltalk.sends d where d.id = c.send_id and d.shop_id = s and c.shop_id = cur;
    update dangoltalk.shops n set connection = o.connection, connection_hint = o.connection_hint from dangoltalk.shops o where n.id = s and o.id = cur and n.connection is null and o.connection is not null;
    if found then update dangoltalk.shops set connection = null, connection_hint = null where id = cur; end if;
    select kakao into old from dangoltalk.shops where id = cur;
    update dangoltalk.shops set kakao = null where id = cur;
    if old is not null then delete from vault.secrets where id = old; end if;
  end if;
  insert into dangoltalk.sessions(token_hash, shop_id) values (extensions.digest(t,'sha256'), s);
  if p_refresh is not null then perform public.dangoltalk_kakao(t, p_refresh); end if;
  return t;
end $$;

create function public.dangoltalk_logout(p_token text) returns void language sql security definer set search_path to '' as $$
  delete from dangoltalk.sessions where token_hash = extensions.digest(p_token,'sha256') $$;

create function public.dangoltalk_load(p_token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return (select jsonb_build_object('acct', left(encode(extensions.digest(id::text,'sha256'),'hex'),16), 'rev', rev, 'data', data) from dangoltalk.shops where id = s and owner is not null);
end $$;

create function public.dangoltalk_save(p_token text, p_data jsonb, p_rev int) returns int language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token); v int;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text) > 1000000 then raise exception 'TOO_BIG'; end if;
  update dangoltalk.shops set data = p_data, rev = rev + 1 where id = s and owner is not null and rev = p_rev returning rev into v;
  if v is null then raise exception 'CONFLICT'; end if;
  return v;
end $$;

create or replace function public.dangoltalk_status(p_token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return jsonb_build_object(
    'connected', (select connection_hint from dangoltalk.shops where id=s),
    'kakao', (select kakao is not null from dangoltalk.shops where id=s),
    'login', (select owner is not null from dangoltalk.shops where id=s),
    'sends', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select d.id, d.message_id, d.mode, d.title, d.send_at, d.status, d.error, d.finished_at, d.created_at, d.code, d.coupon, k.taken, k.used, k.sales
      from dangoltalk.sends d left join lateral (select count(*) taken, count(used_at) used, coalesce(sum(amount),0) sales from dangoltalk.coupons c where c.send_id=d.id) k on true
      where d.shop_id=s order by d.created_at desc limit 100) x), '[]'::jsonb));
end $$;

create or replace function dangoltalk.clean() returns void language plpgsql security definer set search_path to '' as $$
begin
  with old as (select id, kakao from dangoltalk.shops where kakao is not null and seen_at < now() - interval '90 days'),
       cut as (update dangoltalk.shops set kakao = null where id in (select id from old))
  delete from vault.secrets where id in (select kakao from old);
  delete from dangoltalk.sessions where seen_at < now() - interval '180 days';
  delete from dangoltalk.shops where seen_at < now() - interval '180 days' and owner is null and connection is null and kakao is null;
end $$;

revoke all on function public.dangoltalk_login(text,text,text), public.dangoltalk_logout(text), public.dangoltalk_load(text), public.dangoltalk_save(text,jsonb,int) from public;
grant execute on function public.dangoltalk_login(text,text,text), public.dangoltalk_logout(text), public.dangoltalk_load(text), public.dangoltalk_save(text,jsonb,int) to anon, authenticated;
