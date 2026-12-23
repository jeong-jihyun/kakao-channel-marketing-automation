-- 단골톡(PRJ-0133) 자동 발송. 표는 밖에서 볼 수 없는 dangoltalk 스키마에 두고, 아래 함수로만 드나든다.
create extension if not exists pg_cron with schema pg_catalog;
create schema if not exists dangoltalk;
revoke all on schema dangoltalk from public, anon, authenticated;

create table dangoltalk.shops (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,
  connection uuid,                 -- vault.secrets id (발송 업체 키 묶음)
  connection_hint text,            -- 화면에 보일 끝 4자리
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create table dangoltalk.sends (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references dangoltalk.shops(id) on delete cascade,
  message_id text not null check (length(message_id) between 1 and 64),
  mode text not null check (mode in ('test','real')),
  kind text not null check (kind in ('ad','info')),
  title text not null check (length(title) between 1 and 40),
  body text not null check (length(body) between 1 and 1000),
  send_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','sending','sent','failed','unknown','cancelled')),
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  finished_at timestamptz
);
-- 같은 메시지를 두 번 예약하지 못한다
create unique index sends_one_active on dangoltalk.sends (shop_id, message_id) where status in ('scheduled','sending');
create index sends_due on dangoltalk.sends (send_at) where status in ('scheduled','sending');
create index sends_shop on dangoltalk.sends (shop_id, created_at desc);
alter table dangoltalk.shops enable row level security;
alter table dangoltalk.sends enable row level security;

-- 발송 주소를 부를 때 쓰는 비밀. 값은 DB 안에서 만들어지고 밖에 적히지 않는다.
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'dangoltalk_dispatch', '단골톡 자동 발송 호출용');

create function dangoltalk.shop_of(p_token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_token is null or length(p_token) <> 64 then raise exception 'NO_SHOP'; end if;
  update dangoltalk.shops set seen_at = now() where token_hash = extensions.digest(p_token,'sha256') returning id into v;
  if v is null then raise exception 'NO_SHOP'; end if;
  return v;
end $$;

create function dangoltalk.in_window(t timestamptz) returns boolean language sql immutable set search_path = '' as $$
  select (t at time zone 'Asia/Seoul')::time between time '08:00' and time '20:50'
$$;

create function public.dangoltalk_open() returns text language plpgsql security definer set search_path = '' as $$
declare v text := encode(extensions.gen_random_bytes(32),'hex');
begin
  if (select count(*) from dangoltalk.shops where created_at > now() - interval '1 hour') >= 300 then raise exception 'BUSY'; end if;
  insert into dangoltalk.shops(token_hash) values (extensions.digest(v,'sha256'));
  return v;
end $$;

create function public.dangoltalk_schedule(p_token text, p_message_id text, p_mode text, p_kind text, p_title text, p_body text, p_send_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s uuid := dangoltalk.shop_of(p_token); v uuid; t timestamptz := coalesce(p_send_at, now());
begin
  if p_mode = 'real' then
    if (select connection from dangoltalk.shops where id = s) is null then raise exception 'NOT_CONNECTED'; end if;
    if not dangoltalk.in_window(t) then raise exception 'CLOSED_TIME'; end if;
  end if;
  if t < now() - interval '1 minute' then raise exception 'PAST_TIME'; end if;
  if t > now() + interval '366 days' then raise exception 'TOO_FAR'; end if;
  if (select count(*) from dangoltalk.sends where shop_id = s and status in ('scheduled','sending')) >= 50
     or (select count(*) from dangoltalk.sends where shop_id = s and created_at > now() - interval '1 day') >= 100 then raise exception 'TOO_MANY'; end if;
  insert into dangoltalk.sends(shop_id,message_id,mode,kind,title,body,send_at) values (s,p_message_id,p_mode,p_kind,p_title,p_body,t) returning id into v;
  return v;
exception when unique_violation then raise exception 'ALREADY';
end $$;

create function public.dangoltalk_cancel(p_token text, p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  update dangoltalk.sends set status='cancelled', finished_at=now() where id=p_id and shop_id=s and status='scheduled';
  return found;
end $$;

create function public.dangoltalk_status(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return jsonb_build_object(
    'connected', (select connection_hint from dangoltalk.shops where id=s),
    'sends', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select id, message_id, mode, title, send_at, status, error, finished_at, created_at from dangoltalk.sends where shop_id=s order by created_at desc limit 100) x), '[]'::jsonb));
end $$;

create function public.dangoltalk_connect(p_token text, p_keys jsonb, p_hint text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := dangoltalk.shop_of(p_token); old uuid;
begin
  select connection into old from dangoltalk.shops where id=s for update;
  if p_keys is null and exists (select 1 from dangoltalk.sends where shop_id=s and mode='real' and status in ('scheduled','sending')) then raise exception 'HAS_SCHEDULED'; end if;
  update dangoltalk.shops set connection = case when p_keys is null then null else vault.create_secret(p_keys::text, 'dangoltalk_'||gen_random_uuid()::text, '단골톡 발송 연결') end,
    connection_hint = case when p_keys is null then null else left(p_hint,8) end where id=s;
  if old is not null then delete from vault.secrets where id=old; end if;
end $$;

create function dangoltalk.check_dispatch(p_secret text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or extensions.digest(p_secret,'sha256') is distinct from (select extensions.digest(decrypted_secret,'sha256') from vault.decrypted_secrets where name='dangoltalk_dispatch') then raise exception 'FORBIDDEN'; end if;
end $$;

-- 발송 서버가 보낼 것을 집어 간다. 한 번 집은 것은 다시 주지 않아 두 번 나가지 않는다.
create function public.dangoltalk_claim(p_secret text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform dangoltalk.check_dispatch(p_secret);
  with c as (
    update dangoltalk.sends set status='sending', claimed_at=now() where id in (
      select id from dangoltalk.sends where status='scheduled' and mode='real' and send_at <= now() and dangoltalk.in_window(now()) order by send_at limit 5 for update skip locked)
    returning *)
  select jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'body',c.body,'keys',v.decrypted_secret::jsonb)) into r
  from c join dangoltalk.shops h on h.id=c.shop_id left join vault.decrypted_secrets v on v.id=h.connection;
  return coalesce(r,'[]'::jsonb);
end $$;

create function public.dangoltalk_finish(p_secret text, p_id uuid, p_status text, p_provider_id text, p_error text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform dangoltalk.check_dispatch(p_secret);
  if p_status not in ('sent','failed','unknown') then raise exception 'BAD_STATUS'; end if;
  update dangoltalk.sends set status=p_status, provider_id=left(p_provider_id,100), error=left(p_error,300), finished_at=now() where id=p_id and status in ('sending','unknown');
end $$;

-- 1분마다: 시험 발송은 여기서 끝내고, 진짜 발송이 있으면 발송 서버를 깨운다.
create function dangoltalk.tick() returns void language plpgsql security definer set search_path = '' as $$
begin
  update dangoltalk.sends set status='sent', claimed_at=now(), finished_at=now() where status='scheduled' and mode='test' and send_at <= now();
  -- 30분 넘게 못 보낸 것은 늦게라도 보내지 않는다
  update dangoltalk.sends set status='failed', error='LATE', finished_at=now() where status='scheduled' and mode='real' and send_at < now() - interval '30 minutes';
  -- 답을 못 받은 것은 이미 나갔을 수 있어 다시 보내지 않는다
  update dangoltalk.sends set status='unknown', error='NO_ANSWER', finished_at=now() where status='sending' and claimed_at < now() - interval '10 minutes';
  if exists (select 1 from dangoltalk.sends where status='scheduled' and mode='real' and send_at <= now() and dangoltalk.in_window(now())) then
    perform net.http_post(url := 'https://dangoltalk.vercel.app/api/dispatch',
      headers := jsonb_build_object('Content-Type','application/json','x-dispatch-secret',(select decrypted_secret from vault.decrypted_secrets where name='dangoltalk_dispatch')),
      body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end $$;

revoke all on all functions in schema dangoltalk from public, anon, authenticated;
revoke all on function public.dangoltalk_open(), public.dangoltalk_schedule(text,text,text,text,text,text,timestamptz), public.dangoltalk_cancel(text,uuid), public.dangoltalk_status(text), public.dangoltalk_connect(text,jsonb,text), public.dangoltalk_claim(text), public.dangoltalk_finish(text,uuid,text,text,text) from public;
grant execute on function public.dangoltalk_open(), public.dangoltalk_schedule(text,text,text,text,text,text,timestamptz), public.dangoltalk_cancel(text,uuid), public.dangoltalk_status(text), public.dangoltalk_connect(text,jsonb,text), public.dangoltalk_claim(text), public.dangoltalk_finish(text,uuid,text,text,text) to anon;

select cron.schedule('dangoltalk-tick', '* * * * *', 'select dangoltalk.tick()');
select cron.schedule('dangoltalk-clean', '17 19 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'; delete from dangoltalk.shops where seen_at < now() - interval '180 days' and connection is null$$);
