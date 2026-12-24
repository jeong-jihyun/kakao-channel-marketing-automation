-- 7단계: 쿠폰 행사. 주문 → 디자인 → 승인 → 명단 → 자동 발송 → 손님 → 계산대 → 결과와 정산
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'dangoltalk_phone', '손님 번호를 잠그는 열쇠');

create table dangoltalk.clients (          -- 쿠폰을 주문한 가게. 한 사람이 여러 가게를 맡을 수 있다
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references dangoltalk.shops(id) on delete cascade,
  name text not null check (length(name) between 1 and 20),
  till text not null unique default encode(extensions.gen_random_bytes(12),'hex'),  -- 계산대 주소
  misses int not null default 0, miss_at timestamptz,
  created_at timestamptz not null default now(),
  unique (shop_id, name)
);
create table dangoltalk.events (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references dangoltalk.shops(id) on delete cascade,
  client_id uuid not null references dangoltalk.clients(id) on delete cascade,
  code text not null unique default encode(extensions.gen_random_bytes(6),'hex'),        -- 함께 쓰는 쿠폰 링크
  owner_key text not null unique default encode(extensions.gen_random_bytes(16),'hex'),  -- 업주가 보는 승인·결과 주소
  rev int not null default 1,
  kind text not null check (kind in ('won','pct','gift')),
  val int not null default 0, gift text not null default '', cap int not null default 0, min_pay int not null default 0,
  qty int not null check (qty between 1 and 10000),
  from_on date not null, to_on date not null check (to_on >= from_on),
  head text not null default '', design jsonb, art bytea,
  fee text not null default 'event' check (fee in ('event','each')), fee_amount int,
  approved_at timestamptz, approved_by text, paid_at timestamptz,
  mode text check (mode in ('test','real')), send_at timestamptz,
  send_status text check (send_status in ('scheduled','sending','done','failed')), send_error text,
  opens jsonb not null default '{}', demo boolean not null default false,
  created_at timestamptz not null default now(),
  check ((kind='won' and val between 1 and 1000000) or (kind='pct' and val between 1 and 100 and cap between 1 and 10000000) or (kind='gift' and length(gift) between 1 and 12)),
  check (min_pay between 0 and 100000000), check (length(head) <= 26), check (octet_length(art) <= 400000)
);
create index on dangoltalk.events(shop_id, created_at desc);
create index on dangoltalk.events(send_at) where send_status in ('scheduled','sending');
create table dangoltalk.tickets (          -- 쿠폰 한 장. 승인할 때 장수만큼 만든다
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references dangoltalk.events(id) on delete cascade,
  client_id uuid not null references dangoltalk.clients(id) on delete cascade,
  number text not null check (number ~ '^\d{8}$'),
  key text not null unique default encode(extensions.gen_random_bytes(8),'hex'),  -- 명단 손님 한 명만의 링크
  phone bytea, phone_hash bytea,           -- 번호는 잠가서 두고, 같은 사람인지는 hash 로 본다
  listed boolean not null default false,
  status text check (status in ('sending','sent','failed','unknown')), tries int not null default 0, error text, claimed_at timestamptz,
  src text, holder bytea, opened_at timestamptz, taken_at timestamptz,
  used_at timestamptz, amount int, off int, demo boolean not null default false,
  unique (client_id, number), unique (event_id, holder), unique (event_id, phone_hash)
);
create index on dangoltalk.tickets(event_id);
create table dangoltalk.optouts (client_id uuid not null references dangoltalk.clients(id) on delete cascade, phone_hash bytea not null, at timestamptz not null default now(), primary key (client_id, phone_hash));
alter table dangoltalk.clients enable row level security; alter table dangoltalk.events enable row level security;
alter table dangoltalk.tickets enable row level security; alter table dangoltalk.optouts enable row level security;
revoke all on dangoltalk.clients, dangoltalk.events, dangoltalk.tickets, dangoltalk.optouts from public, anon, authenticated;
alter table dangoltalk.sends add column link text, add column image text;

create function dangoltalk.today() returns date language sql stable set search_path to '' as $$ select (now() at time zone 'Asia/Seoul')::date $$;
create function dangoltalk.phone_key() returns bytea language sql stable security definer set search_path to '' as $$ select decode(decrypted_secret,'hex') from vault.decrypted_secrets where name='dangoltalk_phone' $$;
create function dangoltalk.fee_of(p_fee text, p_qty int) returns int language sql immutable set search_path to '' as $$ select case when p_fee='event' then 50000 else p_qty*50 end $$;
create function dangoltalk.benefit(e dangoltalk.events) returns text language sql stable set search_path to '' as $$
  select case e.kind when 'won' then to_char(e.val,'FM9,999,999')||'원 할인' when 'pct' then e.val||'% 할인' else e.gift||' 무료' end $$;
create function dangoltalk.off_of(e dangoltalk.events, p_pay int) returns int language sql immutable set search_path to '' as $$
  select case e.kind when 'won' then least(e.val,p_pay) when 'pct' then least((p_pay::bigint*e.val/100)::int,e.cap) else 0 end $$;

create function dangoltalk.ev_json(e dangoltalk.events) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id',e.id,'code',e.code,'rev',e.rev,'shop',c.name,'kind',e.kind,'val',e.val,'gift',e.gift,'cap',e.cap,'min',e.min_pay,'qty',e.qty,
    'from',e.from_on,'to',e.to_on,'head',e.head,'design',e.design,'art',e.art is not null,'fee',e.fee,'feeAmount',coalesce(e.fee_amount,dangoltalk.fee_of(e.fee,e.qty)),
    'approvedAt',e.approved_at,'approvedBy',e.approved_by,'paidAt',e.paid_at,'mode',e.mode,'sendAt',e.send_at,'sendStatus',e.send_status,'sendError',e.send_error,'demo',e.demo,'createdAt',e.created_at,
    'n',(select jsonb_build_object('listed',count(*) filter (where listed),'sent',count(*) filter (where status='sent'),'failed',count(*) filter (where status='failed'),'unknown',count(*) filter (where status='unknown'),
        'opened',count(opened_at),'taken',count(taken_at),'used',count(used_at),'sales',coalesce(sum(amount),0),'off',coalesce(sum(off),0),'left',count(*) filter (where taken_at is null and not listed)) from dangoltalk.tickets t where t.event_id=e.id),
    'by',coalesce((select jsonb_agg(x) from (select src, count(*) taken, count(used_at) used from dangoltalk.tickets t where t.event_id=e.id and taken_at is not null and src is not null group by src order by src) x),'[]'::jsonb),'opens',e.opens)
  from dangoltalk.clients c where c.id=e.client_id $$;
create function dangoltalk.ev_of(p_token text, p_id uuid) returns dangoltalk.events language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token); e dangoltalk.events;
begin
  select * into e from dangoltalk.events where id=p_id and shop_id=s for update;
  if e.id is null then raise exception 'NO_EVENT'; end if;
  return e;
end $$;

create function public.dangoltalk_ev_list(p_token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return jsonb_build_object(
    'clients',coalesce((select jsonb_agg(jsonb_build_object('name',name,'till',till) order by created_at desc) from dangoltalk.clients where shop_id=s),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(dangoltalk.ev_json(e) order by e.created_at desc) from (select * from dangoltalk.events where shop_id=s order by created_at desc limit 100) e),'[]'::jsonb));
end $$;
create function public.dangoltalk_ev_get(p_token text, p_id uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  return dangoltalk.ev_json(e) || jsonb_build_object('ownerKey',e.owner_key,'till',(select till from dangoltalk.clients where id=e.client_id));
end $$;

-- 주문을 새로 넣거나, 승인 전이면 고친다
create function public.dangoltalk_ev_put(p_token text, p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token); e dangoltalk.events; c uuid; v uuid; old uuid;
begin
  if p_id is not null then e := dangoltalk.ev_of(p_token,p_id); old := e.client_id; if e.approved_at is not null then raise exception 'APPROVED'; end if;
  elsif (select count(*) from dangoltalk.events where shop_id=s and created_at > now() - interval '1 day') >= 30 then raise exception 'TOO_MANY'; end if;
  if (p->>'to')::date < dangoltalk.today() then raise exception 'PAST_TIME'; end if;
  insert into dangoltalk.clients(shop_id,name) values (s,trim(p->>'shop')) on conflict (shop_id,name) do update set name=excluded.name returning id into c;
  if p_id is null then
    insert into dangoltalk.events(shop_id,client_id,kind,val,gift,cap,min_pay,qty,from_on,to_on)
    values (s,c,p->>'kind',(p->>'val')::int,trim(p->>'gift'),(p->>'cap')::int,(p->>'min')::int,(p->>'qty')::int,(p->>'from')::date,(p->>'to')::date) returning id into v;
    return v;
  end if;
  -- 그림에 가게 이름과 혜택이 들어 있어서, 그 내용이 바뀌면 그림을 다시 만들어야 한다
  update dangoltalk.events set client_id=c, kind=p->>'kind', val=(p->>'val')::int, gift=trim(p->>'gift'), cap=(p->>'cap')::int, min_pay=(p->>'min')::int, qty=(p->>'qty')::int, from_on=(p->>'from')::date, to_on=(p->>'to')::date, rev=rev+1,
    art = case when client_id=c and kind=p->>'kind' and val=(p->>'val')::int and gift=trim(p->>'gift') then art end where id=p_id;
  if old<>c and not exists (select 1 from dangoltalk.events where client_id=old) then delete from dangoltalk.clients where id=old; end if;
  return p_id;
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format then raise exception 'BAD_ORDER';
end $$;
create function public.dangoltalk_ev_art(p_token text, p_id uuid, p_art text, p_design jsonb, p_head text) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  if e.approved_at is not null then raise exception 'APPROVED'; end if;
  if length(p_art) > 540000 or length(p_design::text) > 1000 then raise exception 'TOO_BIG'; end if;
  update dangoltalk.events set art=decode(p_art,'base64'), design=p_design, head=left(coalesce(p_head,''),26), rev=rev+1 where id=e.id;
end $$;
create function public.dangoltalk_ev_fee(p_token text, p_id uuid, p_fee text) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  if e.approved_at is not null then raise exception 'APPROVED'; end if;
  update dangoltalk.events set fee=p_fee, rev=rev+1 where id=e.id;
end $$;

create function dangoltalk.approve(p_id uuid, p_by text) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events; need int; i int := 0;
begin
  select * into e from dangoltalk.events where id=p_id for update;
  if e.approved_at is not null then raise exception 'APPROVED'; end if;
  if e.art is null then raise exception 'NO_ART'; end if;
  if e.to_on < dangoltalk.today() then raise exception 'PAST_TIME'; end if;
  loop
    select e.qty - count(*) into need from dangoltalk.tickets where event_id=e.id;
    exit when need <= 0; i := i+1; if i > 20 then raise exception 'BUSY'; end if;
    insert into dangoltalk.tickets(event_id,client_id,number)
      select e.id, e.client_id, lpad((('x'||encode(extensions.gen_random_bytes(5),'hex'))::bit(40)::bigint % 100000000)::text,8,'0') from generate_series(1,need) on conflict do nothing;
  end loop;
  update dangoltalk.events set approved_at=now(), approved_by=p_by, fee_amount=dangoltalk.fee_of(fee,qty) where id=e.id;
end $$;
create function public.dangoltalk_ev_approve(p_token text, p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id); begin perform dangoltalk.approve(e.id,'app'); end $$;

-- 명단: 이름은 받지 않고 번호만 받는다. 다시 올리면 전에 올린 것을 바꾼다
create function public.dangoltalk_ev_people(p_token text, p_id uuid, p_phones text[]) returns jsonb language plpgsql security definer set search_path to '' set enable_nestloop to off as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id); k bytea := dangoltalk.phone_key(); r jsonb; room int;
begin
  if e.approved_at is null then raise exception 'NOT_APPROVED'; end if;
  if e.send_status is not null and e.send_status <> 'failed' then raise exception 'ALREADY'; end if;
  if cardinality(p_phones) > 10000 then raise exception 'TOO_BIG'; end if;
  update dangoltalk.tickets set phone=null, phone_hash=null, listed=false, status=null, tries=0, error=null where event_id=e.id and listed and taken_at is null;
  select count(*) into room from dangoltalk.tickets where event_id=e.id and taken_at is null and not listed;
  with raw as (select p, o from unnest(p_phones) with ordinality u(p,o)),
    good as (select p, min(o) o from raw where p ~ '^01[016789]\d{7,8}$' group by p),
    hashed as (select p, o, extensions.hmac(convert_to(p,'utf8'),k,'sha256') h from good),
    stay as (select h.* from hashed h where not exists (select 1 from dangoltalk.optouts x where x.client_id=e.client_id and x.phone_hash=h.h)
      and not exists (select 1 from dangoltalk.tickets t where t.event_id=e.id and t.phone_hash=h.h)),
    ranked as (select *, row_number() over (order by o) n from stay),
    free as (select id, row_number() over (order by id) n from dangoltalk.tickets where event_id=e.id and taken_at is null and not listed),
    iv as (select r.*, f.id, extensions.gen_random_bytes(16) v from ranked r join free f using (n)),
    done as (update dangoltalk.tickets t set listed=true, src='list', phone=iv.v||extensions.encrypt_iv(convert_to(iv.p,'utf8'),k,iv.v,'aes-cbc/pad:pkcs'), phone_hash=iv.h from iv where t.id=iv.id returning 1)
  select jsonb_build_object('ok',(select count(*) from done),'bad',(select count(*) from raw where p !~ '^01[016789]\d{7,8}$' or p is null),
    'dup',(select count(*) from raw where p ~ '^01[016789]\d{7,8}$')-(select count(*) from good),'stop',(select count(*) from good)-(select count(*) from stay),'over',greatest((select count(*) from stay)-room,0)) into r;
  return r;
end $$;

create function public.dangoltalk_ev_book(p_token text, p_id uuid, p_mode text, p_send_at timestamptz) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id); t timestamptz := coalesce(p_send_at,now());
begin
  if e.approved_at is null then raise exception 'NOT_APPROVED'; end if;
  if e.send_status in ('scheduled','sending') or (e.send_status='done' and e.mode='real') then raise exception 'ALREADY'; end if;
  if not exists (select 1 from dangoltalk.tickets where event_id=e.id and listed) then raise exception 'NO_PEOPLE'; end if;
  if t < now() - interval '1 minute' then raise exception 'PAST_TIME'; end if;
  if (t at time zone 'Asia/Seoul')::date > e.to_on then raise exception 'AFTER_END'; end if;
  if p_mode='real' then
    if (select connection from dangoltalk.shops where id=e.shop_id) is null then raise exception 'NOT_CONNECTED'; end if;
    if not dangoltalk.in_window(t) then raise exception 'CLOSED_TIME'; end if;
    if e.demo then raise exception 'HAS_DEMO'; end if;
  end if;
  update dangoltalk.tickets set status=null, tries=0, error=null where event_id=e.id and status is not null;
  update dangoltalk.events set mode=p_mode, send_at=t, send_status='scheduled', send_error=null where id=e.id;
  if p_send_at is null then perform dangoltalk.tick(); end if;
end $$;
create function public.dangoltalk_ev_unbook(p_token text, p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  if e.send_status is distinct from 'scheduled' then raise exception 'STARTED'; end if;
  update dangoltalk.events set send_status=null, send_at=null, mode=null where id=e.id;
end $$;

-- 1분마다 tick 이 부른다. 시험은 여기서 끝나고, 진짜는 발송 서버가 100명씩 집어 간다
create function dangoltalk.tick_events() returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events;
begin
  for e in select * from dangoltalk.events where send_status='scheduled' and mode='test' and send_at <= now() for update skip locked loop
    update dangoltalk.tickets set status='sent' where event_id=e.id and listed;
    update dangoltalk.events set send_status='done' where id=e.id;
    if exists (select 1 from dangoltalk.shops where id=e.shop_id and kakao is not null) then
      insert into dangoltalk.sends(shop_id,message_id,mode,kind,title,body,send_at,shop_name,link,image)
        select e.shop_id,'ev-'||e.id,'me','ad',dangoltalk.benefit(e),'[시험] '||c.name||coalesce(nullif(E'\n'||e.head,E'\n'),''),now(),c.name,'/e/'||e.code||'?s=talk','/api/art/'||e.code from dangoltalk.clients c where c.id=e.client_id
        on conflict do nothing;
    end if;
  end loop;
  update dangoltalk.events set send_status='failed', send_error='LATE' where send_status='scheduled' and mode='real' and send_at < now() - interval '30 minutes';
  update dangoltalk.events set send_status='sending' where send_status='scheduled' and mode='real' and send_at <= now() and dangoltalk.in_window(now());
  update dangoltalk.tickets t set status='unknown', error='NO_ANSWER' from dangoltalk.events x where x.id=t.event_id and x.send_status='sending' and t.status='sending' and t.claimed_at < now() - interval '10 minutes';
  update dangoltalk.events x set send_status='done' where send_status='sending' and not exists (select 1 from dangoltalk.tickets t where t.event_id=x.id and t.listed and (t.status is null or t.status='sending'));
end $$;
create function public.dangoltalk_ev_claim(p_secret text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events; k bytea; people jsonb;
begin
  perform dangoltalk.check_dispatch(p_secret);
  if not dangoltalk.in_window(now()) then return null; end if;
  select * into e from dangoltalk.events x where send_status='sending' and mode='real' and exists (select 1 from dangoltalk.tickets t where t.event_id=x.id and t.listed and t.status is null) order by send_at limit 1 for update skip locked;
  if e.id is null then return null; end if;
  k := dangoltalk.phone_key();
  with c as (update dangoltalk.tickets set status='sending', claimed_at=now(), tries=tries+1 where id in (select id from dangoltalk.tickets where event_id=e.id and listed and status is null limit 100 for update skip locked) returning id, phone, key)
  select jsonb_agg(jsonb_build_object('id',id,'key',key,'phone',convert_from(extensions.decrypt_iv(substr(phone,17),k,substr(phone,1,16),'aes-cbc/pad:pkcs'),'utf8'))) into people from c;
  return jsonb_build_object('id',e.id,'code',e.code,'shop',(select name from dangoltalk.clients where id=e.client_id),'title',dangoltalk.benefit(e),'head',e.head,'min',e.min_pay,'to',e.to_on,'people',people,
    'keys',(select v.decrypted_secret::jsonb from dangoltalk.shops h join vault.decrypted_secrets v on v.id=h.connection where h.id=e.shop_id));
end $$;
-- 보내기 전에 난 실패만 한 번 더 해 본다. 나갔는지 모르는 것은 다시 보내지 않는다
create function public.dangoltalk_ev_sent(p_secret text, p_ids uuid[], p_status text, p_error text) returns void language plpgsql security definer set search_path to '' as $$
begin
  perform dangoltalk.check_dispatch(p_secret);
  if p_status not in ('sent','failed','unknown') then raise exception 'BAD_STATUS'; end if;
  update dangoltalk.tickets set status=case when p_status='failed' and tries < 2 then null else p_status end, error=left(p_error,200) where id = any(p_ids) and status='sending';
  perform dangoltalk.tick_events();
end $$;

-- 손님 화면. 열쇠 12자리는 함께 쓰는 링크, 16자리는 명단 손님 한 명의 링크
create function public.dangoltalk_ev_page(p_key text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('code',e.code,'shop',c.name,'benefit',dangoltalk.benefit(e),'head',e.head,'min',e.min_pay,'cap',case when e.kind='pct' then e.cap end,'from',e.from_on,'to',e.to_on,'test',e.mode is distinct from 'real' and length(p_key)=16,'mine',length(p_key)=16)
  from dangoltalk.events e join dangoltalk.clients c on c.id=e.client_id
  where e.approved_at is not null and (e.code=p_key or e.id=(select event_id from dangoltalk.tickets where key=p_key and listed)) $$;
create function public.dangoltalk_ev_open(p_key text, p_src text) returns void language plpgsql security definer set search_path to '' as $$
begin
  if length(p_key)=16 then update dangoltalk.tickets set opened_at=now() where key=p_key and opened_at is null;
  else update dangoltalk.events set opens=jsonb_set(opens,array[p_src],to_jsonb(coalesce((opens->>p_src)::int,0)+1)) where code=p_key and approved_at is not null and p_src in ('talk','text','poster','link'); end if;
end $$;
create function public.dangoltalk_ev_take(p_key text, p_holder text, p_src text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events; t dangoltalk.tickets; h bytea; late boolean;
begin
  if p_holder is null or p_holder !~ '^[0-9a-f-]{36}$' then raise exception 'BAD_HOLDER'; end if;
  h := extensions.digest(p_holder,'sha256');
  if length(p_key)=16 then select * into t from dangoltalk.tickets where key=p_key and listed for update; select * into e from dangoltalk.events where id=t.event_id;
  else select * into e from dangoltalk.events where code=p_key for update; select * into t from dangoltalk.tickets where event_id=e.id and holder=h; end if;
  if e.id is null or e.approved_at is null then raise exception 'NO_COUPON'; end if;
  late := e.to_on < dangoltalk.today();
  if t.taken_at is null then
    if late then raise exception 'EXPIRED'; end if;
    if t.id is null then select * into t from dangoltalk.tickets where event_id=e.id and not listed and taken_at is null limit 1 for update skip locked; end if;
    if t.id is null then raise exception 'SOLD_OUT'; end if;
    update dangoltalk.tickets set taken_at=now(), opened_at=coalesce(opened_at,now()), holder=case when listed then null else h end, src=case when listed then 'list' when p_src in ('talk','text','poster') then p_src else 'link' end where id=t.id returning * into t;
  end if;
  return jsonb_build_object('number',t.number,'usedAt',t.used_at,'late',late);
end $$;
create function public.dangoltalk_ev_stop(p_key text) returns void language plpgsql security definer set search_path to '' as $$
begin
  insert into dangoltalk.optouts(client_id,phone_hash) select client_id,phone_hash from dangoltalk.tickets where key=p_key and phone_hash is not null on conflict do nothing;
end $$;
create function public.dangoltalk_ev_image(p_code text) returns text language sql stable security definer set search_path to '' as $$ select translate(encode(art,'base64'),E'\n','') from dangoltalk.events where code=p_code $$;

-- 계산대. 주소를 아는 가게 사람만 쓴다
create function dangoltalk.till_of(p_till text) returns dangoltalk.clients language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients;
begin
  select * into c from dangoltalk.clients where till=p_till for update;
  if c.id is null then raise exception 'NO_TILL'; end if;
  if c.misses >= 30 and c.miss_at > now() - interval '10 minutes' then raise exception 'LOCKED'; end if;
  return c;
end $$;
create function public.dangoltalk_ev_till(p_till text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients;
begin
  select * into c from dangoltalk.clients where till=p_till;
  if c.id is null then return null; end if;
  return jsonb_build_object('shop',c.name,'recent',coalesce((select jsonb_agg(x) from (select t.number, t.used_at "usedAt", t.amount, t.off, dangoltalk.benefit(e) benefit from dangoltalk.tickets t join dangoltalk.events e on e.id=t.event_id where t.client_id=c.id and t.used_at > now() - interval '1 day' and not t.demo order by t.used_at desc limit 5) x),'[]'::jsonb));
end $$;
create function public.dangoltalk_ev_check(p_till text, p_number text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till); t dangoltalk.tickets; e dangoltalk.events; st text;
begin
  select * into t from dangoltalk.tickets where client_id=c.id and number=p_number;
  if t.id is null or t.taken_at is null then
    update dangoltalk.clients set misses=case when miss_at > now() - interval '10 minutes' then misses+1 else 1 end, miss_at=now() where id=c.id;
    return jsonb_build_object('state','none');
  end if;
  select * into e from dangoltalk.events where id=t.event_id;
  st := case when t.used_at is not null then 'used' when e.from_on > dangoltalk.today() then 'early' when e.to_on < dangoltalk.today() then 'late' else 'ok' end;
  return jsonb_build_object('state',st,'number',t.number,'benefit',dangoltalk.benefit(e),'kind',e.kind,'val',e.val,'gift',e.gift,'cap',e.cap,'min',e.min_pay,'from',e.from_on,'to',e.to_on,'usedAt',t.used_at);
end $$;
create function public.dangoltalk_ev_use(p_till text, p_number text, p_pay int) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till); t dangoltalk.tickets; e dangoltalk.events; o int;
begin
  select * into t from dangoltalk.tickets where client_id=c.id and number=p_number for update;
  if t.id is null or t.taken_at is null then raise exception 'NO_COUPON'; end if;
  if t.used_at is not null then raise exception 'USED'; end if;
  select * into e from dangoltalk.events where id=t.event_id;
  if e.from_on > dangoltalk.today() then raise exception 'EARLY'; end if;
  if e.to_on < dangoltalk.today() then raise exception 'EXPIRED'; end if;
  if p_pay is null or p_pay <= 0 or p_pay > 100000000 then raise exception 'BAD_PAY'; end if;
  if p_pay < e.min_pay then raise exception 'UNDER_MIN'; end if;
  o := dangoltalk.off_of(e,p_pay);
  update dangoltalk.tickets set used_at=now(), amount=p_pay-o, off=o where id=t.id;
  return jsonb_build_object('pay',p_pay,'off',o,'due',p_pay-o,'benefit',dangoltalk.benefit(e),'gift',case when e.kind='gift' then e.gift end);
end $$;
create function public.dangoltalk_ev_unuse(p_till text, p_number text) returns boolean language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till);
begin
  update dangoltalk.tickets set used_at=null, amount=null, off=null where client_id=c.id and number=p_number and used_at > now() - interval '1 day';
  return found;
end $$;

-- 업주에게 보내는 주소: 승인하고, 나중에는 같은 주소에서 결과를 본다. 손님 번호는 보이지 않는다
create function public.dangoltalk_ev_owner(p_key text) returns jsonb language sql stable security definer set search_path to '' as $$
  select dangoltalk.ev_json(e) || jsonb_build_object('till',case when e.approved_at is not null then c.till end) from dangoltalk.events e join dangoltalk.clients c on c.id=e.client_id where e.owner_key=p_key $$;
create function public.dangoltalk_ev_owner_approve(p_key text, p_rev int) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events;
begin
  select * into e from dangoltalk.events where owner_key=p_key for update;
  if e.id is null then raise exception 'NO_EVENT'; end if;
  if e.approved_at is null and e.rev <> p_rev then raise exception 'CHANGED'; end if;  -- 보던 사이에 내용이 바뀌었으면 다시 보게 한다
  perform dangoltalk.approve(e.id,'owner');
end $$;

create function public.dangoltalk_ev_paid(p_token text, p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin if e.approved_at is null then raise exception 'NOT_APPROVED'; end if; update dangoltalk.events set paid_at=case when p_on then now() end where id=e.id; end $$;
create function public.dangoltalk_ev_delete(p_token text, p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  if e.send_status in ('scheduled','sending') then raise exception 'HAS_SCHEDULED'; end if;
  -- 손님이 받아 간 쿠폰이 아직 살아 있으면 지우지 않는다
  if e.to_on >= dangoltalk.today() and exists (select 1 from dangoltalk.tickets where event_id=e.id and taken_at is not null and not demo) and e.mode='real' then raise exception 'IN_USE'; end if;
  delete from dangoltalk.events where id=e.id;
  if not exists (select 1 from dangoltalk.events where client_id=e.client_id) then delete from dangoltalk.clients where id=e.client_id; end if;
end $$;
-- 시험 손님: 실제로 보낸 행사에는 넣을 수 없고, 다시 누르면 빠진다
create function public.dangoltalk_ev_demo(p_token text, p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  if e.approved_at is null then raise exception 'NOT_APPROVED'; end if;
  if e.mode='real' then raise exception 'IN_USE'; end if;
  update dangoltalk.tickets set opened_at=null, taken_at=null, used_at=null, amount=null, off=null, demo=false, src=case when listed then 'list' end where event_id=e.id and demo;
  if p_on then
    with p as (select id, listed, row_number() over (order by listed desc, id) n, (random()*8)::int*1000 + greatest(e.min_pay,8000) pay from dangoltalk.tickets where event_id=e.id and taken_at is null order by listed desc, id limit least(greatest(e.qty*7/10,1),200))
    update dangoltalk.tickets t set demo=true, opened_at=now(), taken_at=case when n%5<>0 then now() end, src=case when p.listed then 'list' when n%5=0 then null when n%3=0 then 'poster' when n%3=1 then 'talk' else 'text' end,
      used_at=case when n%5 in (1,3) and e.from_on <= dangoltalk.today() then now() end, off=case when n%5 in (1,3) and e.from_on <= dangoltalk.today() then dangoltalk.off_of(e,pay) end, amount=case when n%5 in (1,3) and e.from_on <= dangoltalk.today() then pay-dangoltalk.off_of(e,pay) end from p where p.id=t.id;
  end if;
  update dangoltalk.events set demo=p_on where id=e.id;
end $$;

create function dangoltalk.move_events(p_from uuid, p_to uuid) returns void language plpgsql security definer set search_path to '' as $$
begin
  update dangoltalk.clients c set name=left(c.name,16)||' (2)' where shop_id=p_from and exists (select 1 from dangoltalk.clients x where x.shop_id=p_to and x.name=c.name);
  update dangoltalk.clients set shop_id=p_to where shop_id=p_from;
  update dangoltalk.events set shop_id=p_to where shop_id=p_from;
end $$;

-- 전에 만든 함수에 행사를 잇는다

create or replace function public.dangoltalk_login(p_token text, p_owner text, p_refresh text) returns text language plpgsql security definer set search_path to '' as $$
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
    perform dangoltalk.move_events(cur, s);
  end if;
  insert into dangoltalk.sessions(token_hash, shop_id) values (extensions.digest(t,'sha256'), s);
  if p_refresh is not null then perform public.dangoltalk_kakao(t, p_refresh); end if;
  return t;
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
      where d.shop_id=s and d.message_id not like 'ev-%' order by d.created_at desc limit 100) x), '[]'::jsonb));
end $$;

create or replace function public.dangoltalk_claim(p_secret text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  perform dangoltalk.check_dispatch(p_secret);
  with c as (
    update dangoltalk.sends set status='sending', claimed_at=now() where id in (
      select id from dangoltalk.sends where status='scheduled' and send_at <= now() and (mode='me' or (mode='real' and dangoltalk.in_window(now()))) order by send_at limit 5 for update skip locked)
    returning *)
  select jsonb_agg(jsonb_build_object('id',c.id,'mode',c.mode,'kind',c.kind,'title',c.title,'body',c.body,'coupon',c.coupon,'shop',c.shop_name,'link',c.link,'image',c.image,
    'code',case when c.coupon is not null or c.mode='me' then c.code end,
    'keys',case when c.mode='real' then v.decrypted_secret::jsonb end,'kakao',case when c.mode='me' then k.decrypted_secret end)) into r
  from c join dangoltalk.shops h on h.id=c.shop_id left join vault.decrypted_secrets v on v.id=h.connection left join vault.decrypted_secrets k on k.id=h.kakao;
  return coalesce(r,'[]'::jsonb);
end $$;

create or replace function dangoltalk.tick() returns void language plpgsql security definer set search_path to '' as $$
begin
  perform dangoltalk.tick_events();
  update dangoltalk.sends set status='sent', claimed_at=now(), finished_at=now() where status='scheduled' and mode='test' and send_at <= now();
  update dangoltalk.sends set status='failed', error='LATE', finished_at=now() where status='scheduled' and mode in ('real','me') and send_at < now() - interval '30 minutes';
  update dangoltalk.sends set status='unknown', error='NO_ANSWER', finished_at=now() where status='sending' and claimed_at < now() - interval '10 minutes';
  if exists (select 1 from dangoltalk.sends where status='scheduled' and send_at <= now() and (mode='me' or (mode='real' and dangoltalk.in_window(now()))))
    or exists (select 1 from dangoltalk.events where send_status='sending' and mode='real' and dangoltalk.in_window(now())) then
    perform net.http_post(url := 'https://dangoltalk.vercel.app/api/dispatch',
      headers := jsonb_build_object('Content-Type','application/json','x-dispatch-secret',(select decrypted_secret from vault.decrypted_secrets where name='dangoltalk_dispatch')),
      body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end $$;

create or replace function dangoltalk.clean() returns void language plpgsql security definer set search_path to '' as $$
begin
  with old as (select id, kakao from dangoltalk.shops where kakao is not null and seen_at < now() - interval '90 days'),
       cut as (update dangoltalk.shops set kakao = null where id in (select id from old))
  delete from vault.secrets where id in (select kakao from old);
  delete from dangoltalk.sessions where seen_at < now() - interval '180 days';
  delete from dangoltalk.shops where seen_at < now() - interval '180 days' and owner is null and connection is null and kakao is null;
  -- 손님 번호는 행사가 끝나고 30일 뒤 지운다
  update dangoltalk.tickets t set phone = null, phone_hash = null from dangoltalk.events e where e.id = t.event_id and e.to_on < current_date - 30 and t.phone is not null;
end $$;

revoke all on all functions in schema dangoltalk from public, anon, authenticated;
do $$ declare f record; begin
  for f in select oid::regprocedure::text sig from pg_proc where proname like 'dangoltalk\_ev\_%' and pronamespace='public'::regnamespace loop
    execute 'revoke all on function '||f.sig||' from public'; execute 'grant execute on function '||f.sig||' to anon, authenticated';
  end loop; end $$;
