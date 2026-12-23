-- 보내기 → 손님 화면 → 쿠폰 받기 → 가게에서 쓰기 → 성과 기록
alter table dangoltalk.sends
  add column code text not null default encode(extensions.gen_random_bytes(6),'hex') unique,
  add column shop_name text not null default '' check (length(shop_name) <= 40),
  add column coupon text check (length(coupon) between 1 and 40),
  add column coupon_days int not null default 14 check (coupon_days between 1 and 90);

create table dangoltalk.coupons (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references dangoltalk.shops(id) on delete cascade,
  send_id uuid not null references dangoltalk.sends(id) on delete cascade,
  number text not null check (number ~ '^\d{6}$'),
  holder bytea not null,
  claimed_at timestamptz not null default now(),
  used_at timestamptz,
  amount int check (amount between 0 and 100000000),
  unique (shop_id, number), unique (send_id, holder)
);
alter table dangoltalk.coupons enable row level security;
revoke all on dangoltalk.coupons from public, anon, authenticated;

create function dangoltalk.coupon_until(s dangoltalk.sends) returns date language sql stable set search_path to '' as $$
  select (coalesce(s.finished_at, s.send_at) at time zone 'Asia/Seoul')::date + s.coupon_days $$;

create function public.dangoltalk_book(p_token text, p_message_id text, p_mode text, p_kind text, p_title text, p_body text, p_send_at timestamptz, p_shop_name text, p_coupon text, p_days int)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  v := public.dangoltalk_schedule(p_token, p_message_id, p_mode, p_kind, p_title, p_body, p_send_at);
  update dangoltalk.sends set shop_name = left(coalesce(p_shop_name,''),40), coupon = nullif(left(trim(p_coupon),40),''), coupon_days = coalesce(p_days,14),
    -- '지금 시험'은 기다리지 않고 바로 끝낸다. 예약 시험은 1분마다 도는 tick 이 처리한다
    status = case when p_mode='test' and p_send_at is null then 'sent' else status end,
    finished_at = case when p_mode='test' and p_send_at is null then now() end
  where id = v;
  return v;
end $$;

create function public.dangoltalk_page(p_code text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('mode',s.mode,'kind',s.kind,'title',s.title,'body',s.body,'shop',s.shop_name,'coupon',s.coupon,'until',dangoltalk.coupon_until(s))
  from dangoltalk.sends s where s.code = p_code and s.status in ('sent','sending','unknown') $$;

-- 손님 이름이나 전화번호는 받지 않는다. 손님 기기가 만든 임의 값(holder)으로 같은 사람인지만 안다
create function public.dangoltalk_take(p_code text, p_holder text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s dangoltalk.sends; c dangoltalk.coupons; h bytea; n text; max_n int;
begin
  if p_holder is null or p_holder !~ '^[0-9a-f-]{36}$' then raise exception 'BAD_HOLDER'; end if;
  h := extensions.digest(p_holder,'sha256');
  select * into s from dangoltalk.sends where code = p_code and status in ('sent','sending','unknown') and coupon is not null for update;
  if s.id is null then raise exception 'NO_COUPON'; end if;
  select * into c from dangoltalk.coupons where send_id = s.id and holder = h;
  if c.id is null then
    if (now() at time zone 'Asia/Seoul')::date > dangoltalk.coupon_until(s) then raise exception 'EXPIRED'; end if;
    max_n := case when s.mode='test' then 20 else 5000 end;
    if (select count(*) from dangoltalk.coupons where send_id = s.id) >= max_n
      or (select count(*) from dangoltalk.coupons where send_id = s.id and claimed_at > now() - interval '1 minute') >= 200 then raise exception 'SOLD_OUT'; end if;
    for i in 1..20 loop
      n := lpad(((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
      insert into dangoltalk.coupons(shop_id,send_id,number,holder) values (s.shop_id,s.id,n,h) on conflict do nothing returning * into c;
      exit when c.id is not null;
    end loop;
    if c.id is null then raise exception 'BUSY'; end if;
  end if;
  return jsonb_build_object('number',c.number,'usedAt',c.used_at);
end $$;

create function public.dangoltalk_use(p_token text, p_number text, p_amount int) returns jsonb language plpgsql security definer set search_path to '' as $$
declare v uuid := dangoltalk.shop_of(p_token); c dangoltalk.coupons; s dangoltalk.sends;
begin
  select * into c from dangoltalk.coupons where shop_id = v and number = p_number for update;
  if c.id is null then raise exception 'NO_COUPON'; end if;
  if c.used_at is not null then raise exception 'USED'; end if;
  select * into s from dangoltalk.sends where id = c.send_id;
  if (now() at time zone 'Asia/Seoul')::date > dangoltalk.coupon_until(s) then raise exception 'EXPIRED'; end if;
  update dangoltalk.coupons set used_at = now(), amount = p_amount where id = c.id;
  return jsonb_build_object('coupon',s.coupon,'title',s.title,'mode',s.mode);
end $$;

create function public.dangoltalk_unuse(p_token text, p_number text) returns boolean language plpgsql security definer set search_path to '' as $$
declare v uuid := dangoltalk.shop_of(p_token);
begin
  update dangoltalk.coupons set used_at = null, amount = null where shop_id = v and number = p_number and used_at > now() - interval '1 day';
  return found;
end $$;

create or replace function public.dangoltalk_status(p_token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return jsonb_build_object(
    'connected', (select connection_hint from dangoltalk.shops where id=s),
    'sends', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select d.id, d.message_id, d.mode, d.title, d.send_at, d.status, d.error, d.finished_at, d.created_at, d.code, d.coupon, k.taken, k.used, k.sales
      from dangoltalk.sends d left join lateral (select count(*) taken, count(used_at) used, coalesce(sum(amount),0) sales from dangoltalk.coupons c where c.send_id=d.id) k on true
      where d.shop_id=s order by d.created_at desc limit 100) x), '[]'::jsonb));
end $$;

create or replace function public.dangoltalk_claim(p_secret text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  perform dangoltalk.check_dispatch(p_secret);
  with c as (
    update dangoltalk.sends set status='sending', claimed_at=now() where id in (
      select id from dangoltalk.sends where status='scheduled' and mode='real' and send_at <= now() and dangoltalk.in_window(now()) order by send_at limit 5 for update skip locked)
    returning *)
  select jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'body',c.body,'code',case when c.coupon is not null then c.code end,'keys',v.decrypted_secret::jsonb)) into r
  from c join dangoltalk.shops h on h.id=c.shop_id left join vault.decrypted_secrets v on v.id=h.connection;
  return coalesce(r,'[]'::jsonb);
end $$;

revoke all on function dangoltalk.coupon_until(dangoltalk.sends) from public, anon, authenticated;
revoke all on function public.dangoltalk_book(text,text,text,text,text,text,timestamptz,text,text,int), public.dangoltalk_page(text), public.dangoltalk_take(text,text), public.dangoltalk_use(text,text,int), public.dangoltalk_unuse(text,text) from public;
grant execute on function public.dangoltalk_book(text,text,text,text,text,text,timestamptz,text,text,int), public.dangoltalk_page(text), public.dangoltalk_take(text,text), public.dangoltalk_use(text,text,int), public.dangoltalk_unuse(text,text) to anon, authenticated;
