-- 8단계: 적립식 쿠폰. 한 번 올 때 도장 1개, 다 모으면 같은 번호가 무료 쿠폰이 되고 끝난다
alter table dangoltalk.events add column need int not null default 0 check (need = 0 or need between 2 and 20);  -- 0이면 한 번 오면 바로 쓰는 쿠폰
alter table dangoltalk.tickets add column stamps timestamptz[] not null default '{}';                           -- 도장 찍은 때
create function dangoltalk.title(e dangoltalk.events) returns text language sql stable set search_path to '' as $$ select case when e.need > 0 then e.need||'번 오면 ' else '' end||dangoltalk.benefit(e) $$;

create or replace function dangoltalk.ev_json(e dangoltalk.events) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id',e.id,'code',e.code,'rev',e.rev,'shop',c.name,'kind',e.kind,'val',e.val,'gift',e.gift,'cap',e.cap,'min',e.min_pay,'qty',e.qty,'need',e.need,
    'from',e.from_on,'to',e.to_on,'head',e.head,'design',e.design,'art',e.art is not null,'fee',e.fee,'feeAmount',coalesce(e.fee_amount,dangoltalk.fee_of(e.fee,e.qty)),
    'approvedAt',e.approved_at,'approvedBy',e.approved_by,'paidAt',e.paid_at,'mode',e.mode,'sendAt',e.send_at,'sendStatus',e.send_status,'sendError',e.send_error,'demo',e.demo,'createdAt',e.created_at,
    'n',(select jsonb_build_object('listed',count(*) filter (where listed),'sent',count(*) filter (where status='sent'),'failed',count(*) filter (where status='failed'),'unknown',count(*) filter (where status='unknown'),
        'opened',count(opened_at),'taken',count(taken_at),'used',count(used_at),'sales',coalesce(sum(amount),0),'off',coalesce(sum(off),0),'stamps',coalesce(sum(cardinality(stamps)),0),'started',count(*) filter (where stamps <> '{}'),'full',count(*) filter (where e.need > 0 and cardinality(stamps) >= e.need),'left',count(*) filter (where taken_at is null and not listed)) from dangoltalk.tickets t where t.event_id=e.id),
    'by',coalesce((select jsonb_agg(x) from (select src, count(*) taken, count(used_at) used from dangoltalk.tickets t where t.event_id=e.id and taken_at is not null and src is not null group by src order by src) x),'[]'::jsonb),'opens',e.opens)
  from dangoltalk.clients c where c.id=e.client_id $$;
create or replace function public.dangoltalk_ev_put(p_token text, p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token); e dangoltalk.events; c uuid; v uuid; old uuid;
begin
  if p_id is not null then e := dangoltalk.ev_of(p_token,p_id); old := e.client_id; if e.approved_at is not null then raise exception 'APPROVED'; end if;
  elsif (select count(*) from dangoltalk.events where shop_id=s and created_at > now() - interval '1 day') >= 30 then raise exception 'TOO_MANY'; end if;
  if (p->>'to')::date < dangoltalk.today() then raise exception 'PAST_TIME'; end if;
  insert into dangoltalk.clients(shop_id,name) values (s,trim(p->>'shop')) on conflict (shop_id,name) do update set name=excluded.name returning id into c;
  if p_id is null then
    insert into dangoltalk.events(shop_id,client_id,kind,val,gift,cap,min_pay,qty,from_on,to_on,need)
    values (s,c,p->>'kind',(p->>'val')::int,trim(p->>'gift'),(p->>'cap')::int,(p->>'min')::int,(p->>'qty')::int,(p->>'from')::date,(p->>'to')::date,coalesce((p->>'need')::int,0)) returning id into v;
    return v;
  end if;
  -- 그림에 가게 이름과 혜택이 들어 있어서, 그 내용이 바뀌면 그림을 다시 만들어야 한다
  update dangoltalk.events set client_id=c, kind=p->>'kind', val=(p->>'val')::int, gift=trim(p->>'gift'), cap=(p->>'cap')::int, min_pay=(p->>'min')::int, qty=(p->>'qty')::int, from_on=(p->>'from')::date, to_on=(p->>'to')::date, rev=rev+1, need=coalesce((p->>'need')::int,0),
    art = case when client_id=c and kind=p->>'kind' and val=(p->>'val')::int and gift=trim(p->>'gift') and need=coalesce((p->>'need')::int,0) then art end where id=p_id;
  if old<>c and not exists (select 1 from dangoltalk.events where client_id=old) then delete from dangoltalk.clients where id=old; end if;
  return p_id;
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format then raise exception 'BAD_ORDER';
end $$;
create or replace function dangoltalk.tick_events() returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events;
begin
  for e in select * from dangoltalk.events where send_status='scheduled' and mode='test' and send_at <= now() for update skip locked loop
    update dangoltalk.tickets set status='sent' where event_id=e.id and listed;
    update dangoltalk.events set send_status='done' where id=e.id;
    if exists (select 1 from dangoltalk.shops where id=e.shop_id and kakao is not null) then
      insert into dangoltalk.sends(shop_id,message_id,mode,kind,title,body,send_at,shop_name,link,image)
        select e.shop_id,'ev-'||e.id,'me','ad',dangoltalk.title(e),'[시험] '||c.name||coalesce(nullif(E'\n'||e.head,E'\n'),''),now(),c.name,'/e/'||e.code||'?s=talk','/api/art/'||e.code from dangoltalk.clients c where c.id=e.client_id
        on conflict do nothing;
    end if;
  end loop;
  update dangoltalk.events set send_status='failed', send_error='LATE' where send_status='scheduled' and mode='real' and send_at < now() - interval '30 minutes';
  update dangoltalk.events set send_status='sending' where send_status='scheduled' and mode='real' and send_at <= now() and dangoltalk.in_window(now());
  update dangoltalk.tickets t set status='unknown', error='NO_ANSWER' from dangoltalk.events x where x.id=t.event_id and x.send_status='sending' and t.status='sending' and t.claimed_at < now() - interval '10 minutes';
  update dangoltalk.events x set send_status='done' where send_status='sending' and not exists (select 1 from dangoltalk.tickets t where t.event_id=x.id and t.listed and (t.status is null or t.status='sending'));
end $$;
create or replace function public.dangoltalk_ev_claim(p_secret text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events; k bytea; people jsonb;
begin
  perform dangoltalk.check_dispatch(p_secret);
  if not dangoltalk.in_window(now()) then return null; end if;
  select * into e from dangoltalk.events x where send_status='sending' and mode='real' and exists (select 1 from dangoltalk.tickets t where t.event_id=x.id and t.listed and t.status is null) order by send_at limit 1 for update skip locked;
  if e.id is null then return null; end if;
  k := dangoltalk.phone_key();
  with c as (update dangoltalk.tickets set status='sending', claimed_at=now(), tries=tries+1 where id in (select id from dangoltalk.tickets where event_id=e.id and listed and status is null limit 100 for update skip locked) returning id, phone, key)
  select jsonb_agg(jsonb_build_object('id',id,'key',key,'phone',convert_from(extensions.decrypt_iv(substr(phone,17),k,substr(phone,1,16),'aes-cbc/pad:pkcs'),'utf8'))) into people from c;
  return jsonb_build_object('id',e.id,'code',e.code,'shop',(select name from dangoltalk.clients where id=e.client_id),'title',dangoltalk.title(e),'need',e.need,'head',e.head,'min',e.min_pay,'to',e.to_on,'people',people,
    'keys',(select v.decrypted_secret::jsonb from dangoltalk.shops h join vault.decrypted_secrets v on v.id=h.connection where h.id=e.shop_id));
end $$;

-- 적립 카드는 몇 달 동안 쓴다. 그래서 함께 쓰는 링크로 받은 카드도 자기만의 주소(열쇠 16자리)로 다른 기기에서 열 수 있다
create or replace function public.dangoltalk_ev_page(p_key text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('code',e.code,'shop',c.name,'benefit',dangoltalk.benefit(e),'head',e.head,'min',e.min_pay,'cap',case when e.kind='pct' then e.cap end,'need',e.need,'from',e.from_on,'to',e.to_on,'test',e.mode is distinct from 'real' and coalesce(t.listed,false),'mine',coalesce(t.listed,false),'taken',t.taken_at is not null)
  from dangoltalk.events e join dangoltalk.clients c on c.id=e.client_id left join dangoltalk.tickets t on t.event_id=e.id and t.key=p_key and (t.listed or t.taken_at is not null)
  where e.approved_at is not null and (e.code=p_key or t.id is not null) $$;
create or replace function public.dangoltalk_ev_take(p_key text, p_holder text, p_src text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events; t dangoltalk.tickets; h bytea; late boolean;
begin
  if p_holder is null or p_holder !~ '^[0-9a-f-]{36}$' then raise exception 'BAD_HOLDER'; end if;
  h := extensions.digest(p_holder,'sha256');
  if length(p_key)=16 then select * into t from dangoltalk.tickets where key=p_key and (listed or taken_at is not null) for update; select * into e from dangoltalk.events where id=t.event_id;
  else select * into e from dangoltalk.events where code=p_key for update; select * into t from dangoltalk.tickets where event_id=e.id and holder=h; end if;
  if e.id is null or e.approved_at is null then raise exception 'NO_COUPON'; end if;
  late := e.to_on < dangoltalk.today();
  if t.taken_at is null then
    if late then raise exception 'EXPIRED'; end if;
    if t.id is null then select * into t from dangoltalk.tickets where event_id=e.id and not listed and taken_at is null limit 1 for update skip locked; end if;
    if t.id is null then raise exception 'SOLD_OUT'; end if;
    update dangoltalk.tickets set taken_at=now(), opened_at=coalesce(opened_at,now()), holder=case when listed then null else h end, src=case when listed then 'list' when p_src in ('talk','text','poster') then p_src else 'link' end where id=t.id returning * into t;
  end if;
  return jsonb_build_object('number',t.number,'usedAt',t.used_at,'late',late,'stamps',cardinality(t.stamps),'need',e.need,'key',case when e.need > 0 then t.key end);
end $$;
create or replace function public.dangoltalk_ev_check(p_till text, p_number text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till); t dangoltalk.tickets; e dangoltalk.events; st text;
begin
  select * into t from dangoltalk.tickets where client_id=c.id and number=p_number;
  if t.id is null or t.taken_at is null then
    update dangoltalk.clients set misses=case when miss_at > now() - interval '10 minutes' then misses+1 else 1 end, miss_at=now() where id=c.id;
    return jsonb_build_object('state','none');
  end if;
  select * into e from dangoltalk.events where id=t.event_id;
  st := case when t.used_at is not null then 'used' when e.from_on > dangoltalk.today() then 'early' when e.to_on < dangoltalk.today() then 'late' when cardinality(t.stamps) < e.need then 'stamp' else 'ok' end;
  return jsonb_build_object('state',st,'number',t.number,'benefit',dangoltalk.benefit(e),'kind',e.kind,'val',e.val,'gift',e.gift,'cap',e.cap,'min',e.min_pay,'from',e.from_on,'to',e.to_on,'usedAt',t.used_at,'need',e.need,'stamps',cardinality(t.stamps),'stampAt',t.stamps[cardinality(t.stamps)],'just',coalesce(t.stamps[cardinality(t.stamps)] > now() - interval '10 minutes',false));
end $$;
create or replace function public.dangoltalk_ev_use(p_till text, p_number text, p_pay int) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till); t dangoltalk.tickets; e dangoltalk.events; o int;
begin
  select * into t from dangoltalk.tickets where client_id=c.id and number=p_number for update;
  if t.id is null or t.taken_at is null then raise exception 'NO_COUPON'; end if;
  if t.used_at is not null then raise exception 'USED'; end if;
  select * into e from dangoltalk.events where id=t.event_id;
  if e.from_on > dangoltalk.today() then raise exception 'EARLY'; end if;
  if e.to_on < dangoltalk.today() then raise exception 'EXPIRED'; end if;
  if cardinality(t.stamps) < e.need then raise exception 'NOT_FULL'; end if;
  -- 다 모은 무료 쿠폰은 다른 것을 사지 않아도 쓸 수 있다
  if p_pay is null or p_pay < 0 or (p_pay = 0 and not (e.need > 0 and e.kind = 'gift')) or p_pay > 100000000 then raise exception 'BAD_PAY'; end if;
  if e.need = 0 and p_pay < e.min_pay then raise exception 'UNDER_MIN'; end if;
  o := dangoltalk.off_of(e,p_pay);
  update dangoltalk.tickets set used_at=now(), amount=p_pay-o, off=o where id=t.id;
  return jsonb_build_object('pay',p_pay,'off',o,'due',p_pay-o,'benefit',dangoltalk.benefit(e),'gift',case when e.kind='gift' then e.gift end);
end $$;
create function public.dangoltalk_ev_stamp(p_till text, p_number text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till); t dangoltalk.tickets; e dangoltalk.events;
begin
  select * into t from dangoltalk.tickets where client_id=c.id and number=p_number for update;
  if t.id is null or t.taken_at is null then raise exception 'NO_COUPON'; end if;
  if t.used_at is not null then raise exception 'USED'; end if;
  select * into e from dangoltalk.events where id=t.event_id;
  if e.from_on > dangoltalk.today() then raise exception 'EARLY'; end if;
  if e.to_on < dangoltalk.today() then raise exception 'EXPIRED'; end if;
  if cardinality(t.stamps) >= e.need then raise exception 'FULL'; end if;
  if t.stamps[cardinality(t.stamps)] > now() - interval '10 minutes' then raise exception 'JUST'; end if;  -- 두 번 눌러도 한 개
  update dangoltalk.tickets set stamps=stamps||now() where id=t.id returning * into t;
  return jsonb_build_object('stamps',cardinality(t.stamps),'need',e.need,'benefit',dangoltalk.benefit(e));
end $$;
create function public.dangoltalk_ev_unstamp(p_till text, p_number text) returns boolean language plpgsql security definer set search_path to '' as $$
declare c dangoltalk.clients := dangoltalk.till_of(p_till);
begin
  update dangoltalk.tickets set stamps=trim_array(stamps,1) where client_id=c.id and number=p_number and used_at is null and stamps[cardinality(stamps)] > now() - interval '1 day';
  return found;
end $$;
create or replace function public.dangoltalk_ev_demo(p_token text, p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path to '' as $$
declare e dangoltalk.events := dangoltalk.ev_of(p_token,p_id);
begin
  if e.approved_at is null then raise exception 'NOT_APPROVED'; end if;
  if e.mode='real' then raise exception 'IN_USE'; end if;
  update dangoltalk.tickets set opened_at=null, taken_at=null, used_at=null, amount=null, off=null, stamps='{}', demo=false, src=case when listed then 'list' end where event_id=e.id and demo;
  if p_on then
    with p as (select id, listed, row_number() over (order by listed desc, id) n, (random()*8)::int*1000 + greatest(e.min_pay,8000) pay from dangoltalk.tickets where event_id=e.id and taken_at is null order by listed desc, id limit least(greatest(e.qty*7/10,1),200))
    update dangoltalk.tickets t set demo=true, opened_at=now(), taken_at=case when n%5<>0 then now() end, src=case when p.listed then 'list' when n%5=0 then null when n%3=0 then 'poster' when n%3=1 then 'talk' else 'text' end,
      used_at=case when n%5 in (1,3) and e.from_on <= dangoltalk.today() then now() end, off=case when n%5 in (1,3) and e.from_on <= dangoltalk.today() then dangoltalk.off_of(e,pay) end, amount=case when n%5 in (1,3) and e.from_on <= dangoltalk.today() then pay-dangoltalk.off_of(e,pay) end from p where p.id=t.id;
  end if;
  if p_on and e.need > 0 then  -- 열에 하나는 다 모아 쓰고, 하나는 다 모으고, 나머지는 모으는 중
    with p as (select id, row_number() over (order by listed desc, id) n from dangoltalk.tickets where event_id=e.id and demo and taken_at is not null),
      k as (select id, n, case when n%8 in (1,2) then e.need else 1+n%(e.need-1) end got from p)
    update dangoltalk.tickets t set stamps=array(select now()-g*interval '2 days' from generate_series(k.got-1,0,-1) g), used_at=case when n%8=1 and e.from_on <= dangoltalk.today() then now() end, amount=case when n%8=1 then t.amount end, off=case when n%8=1 then t.off end from k where k.id=t.id;
  end if;
  update dangoltalk.events set demo=p_on where id=e.id;
end $$;

revoke all on all functions in schema dangoltalk from public, anon, authenticated;
revoke all on function public.dangoltalk_ev_stamp(text,text), public.dangoltalk_ev_unstamp(text,text) from public;
grant execute on function public.dangoltalk_ev_stamp(text,text), public.dangoltalk_ev_unstamp(text,text) to anon, authenticated;
