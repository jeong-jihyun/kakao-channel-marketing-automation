alter table dangoltalk.shops add column kakao uuid;
alter table dangoltalk.sends drop constraint sends_mode_check;
alter table dangoltalk.sends add constraint sends_mode_check check (mode in ('test','me','real'));

create or replace function public.dangoltalk_schedule(p_token text, p_message_id text, p_mode text, p_kind text, p_title text, p_body text, p_send_at timestamptz)
returns uuid language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token); v uuid; t timestamptz := coalesce(p_send_at, now());
begin
  if p_mode = 'real' then
    if (select connection from dangoltalk.shops where id = s) is null then raise exception 'NOT_CONNECTED'; end if;
    if not dangoltalk.in_window(t) then raise exception 'CLOSED_TIME'; end if;
  elsif p_mode = 'me' then
    if (select kakao from dangoltalk.shops where id = s) is null then raise exception 'NO_KAKAO'; end if;
  end if;
  if t < now() - interval '1 minute' then raise exception 'PAST_TIME'; end if;
  if t > now() + interval '366 days' then raise exception 'TOO_FAR'; end if;
  if (select count(*) from dangoltalk.sends where shop_id = s and status in ('scheduled','sending')) >= 50
     or (select count(*) from dangoltalk.sends where shop_id = s and created_at > now() - interval '1 day') >= 100 then raise exception 'TOO_MANY'; end if;
  insert into dangoltalk.sends(shop_id,message_id,mode,kind,title,body,send_at) values (s,p_message_id,p_mode,p_kind,p_title,p_body,t) returning id into v;
  return v;
exception when unique_violation then raise exception 'ALREADY';
end $$;

create or replace function dangoltalk.tick() returns void language plpgsql security definer set search_path to '' as $$
begin
  update dangoltalk.sends set status='sent', claimed_at=now(), finished_at=now() where status='scheduled' and mode='test' and send_at <= now();
  update dangoltalk.sends set status='failed', error='LATE', finished_at=now() where status='scheduled' and mode in ('real','me') and send_at < now() - interval '30 minutes';
  update dangoltalk.sends set status='unknown', error='NO_ANSWER', finished_at=now() where status='sending' and claimed_at < now() - interval '10 minutes';
  if exists (select 1 from dangoltalk.sends where status='scheduled' and send_at <= now() and (mode='me' or (mode='real' and dangoltalk.in_window(now())))) then
    perform net.http_post(url := 'https://dangoltalk.vercel.app/api/dispatch',
      headers := jsonb_build_object('Content-Type','application/json','x-dispatch-secret',(select decrypted_secret from vault.decrypted_secrets where name='dangoltalk_dispatch')),
      body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end $$;

create or replace function public.dangoltalk_book(p_token text, p_message_id text, p_mode text, p_kind text, p_title text, p_body text, p_send_at timestamptz, p_shop_name text, p_coupon text, p_days int)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  v := public.dangoltalk_schedule(p_token, p_message_id, p_mode, p_kind, p_title, p_body, p_send_at);
  update dangoltalk.sends set shop_name = left(coalesce(p_shop_name,''),40), coupon = nullif(left(trim(p_coupon),40),''), coupon_days = coalesce(p_days,14),
    status = case when p_mode='test' and p_send_at is null then 'sent' else status end,
    finished_at = case when p_mode='test' and p_send_at is null then now() end
  where id = v;
  if p_send_at is null and p_mode <> 'test' then perform dangoltalk.tick(); end if;
  return v;
end $$;

create or replace function public.dangoltalk_claim(p_secret text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  perform dangoltalk.check_dispatch(p_secret);
  with c as (
    update dangoltalk.sends set status='sending', claimed_at=now() where id in (
      select id from dangoltalk.sends where status='scheduled' and send_at <= now() and (mode='me' or (mode='real' and dangoltalk.in_window(now()))) order by send_at limit 5 for update skip locked)
    returning *)
  select jsonb_agg(jsonb_build_object('id',c.id,'mode',c.mode,'kind',c.kind,'title',c.title,'body',c.body,'coupon',c.coupon,'shop',c.shop_name,
    'code',case when c.coupon is not null or c.mode='me' then c.code end,
    'keys',case when c.mode='real' then v.decrypted_secret::jsonb end,'kakao',case when c.mode='me' then k.decrypted_secret end)) into r
  from c join dangoltalk.shops h on h.id=c.shop_id left join vault.decrypted_secrets v on v.id=h.connection left join vault.decrypted_secrets k on k.id=h.kakao;
  return coalesce(r,'[]'::jsonb);
end $$;

create function public.dangoltalk_kakao(p_token text, p_refresh text) returns void language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token); old uuid;
begin
  if length(p_refresh) > 2000 then raise exception 'BAD_KEY'; end if;
  select kakao into old from dangoltalk.shops where id=s for update;
  if p_refresh is null then update dangoltalk.sends set status='cancelled', finished_at=now() where shop_id=s and mode='me' and status='scheduled'; end if;
  update dangoltalk.shops set kakao = case when p_refresh is null then null else vault.create_secret(p_refresh, 'dangoltalk_k_'||gen_random_uuid()::text, '단골톡 내 카카오톡') end where id=s;
  if old is not null then delete from vault.secrets where id=old; end if;
end $$;

create function public.dangoltalk_kakao_renew(p_secret text, p_send uuid, p_refresh text) returns void language plpgsql security definer set search_path to '' as $$
declare k uuid;
begin
  perform dangoltalk.check_dispatch(p_secret);
  select h.kakao into k from dangoltalk.sends d join dangoltalk.shops h on h.id=d.shop_id where d.id=p_send;
  if k is not null and p_refresh is not null and length(p_refresh) <= 2000 then perform vault.update_secret(k, p_refresh); end if;
end $$;

create or replace function public.dangoltalk_status(p_token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return jsonb_build_object(
    'connected', (select connection_hint from dangoltalk.shops where id=s),
    'kakao', (select kakao is not null from dangoltalk.shops where id=s),
    'sends', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select d.id, d.message_id, d.mode, d.title, d.send_at, d.status, d.error, d.finished_at, d.created_at, d.code, d.coupon, k.taken, k.used, k.sales
      from dangoltalk.sends d left join lateral (select count(*) taken, count(used_at) used, coalesce(sum(amount),0) sales from dangoltalk.coupons c where c.send_id=d.id) k on true
      where d.shop_id=s order by d.created_at desc limit 100) x), '[]'::jsonb));
end $$;

create function dangoltalk.clean() returns void language plpgsql security definer set search_path to '' as $$
begin
  with old as (select id, kakao from dangoltalk.shops where kakao is not null and seen_at < now() - interval '90 days'),
       cut as (update dangoltalk.shops set kakao = null where id in (select id from old))
  delete from vault.secrets where id in (select kakao from old);
  delete from dangoltalk.shops where seen_at < now() - interval '180 days' and connection is null and kakao is null;
end $$;
select cron.schedule('dangoltalk-clean','17 19 * * *',$c$delete from cron.job_run_details where end_time < now() - interval '3 days'; select dangoltalk.clean()$c$);

revoke all on function dangoltalk.clean() from public, anon, authenticated;
revoke all on function public.dangoltalk_kakao(text,text), public.dangoltalk_kakao_renew(text,uuid,text) from public;
grant execute on function public.dangoltalk_kakao(text,text), public.dangoltalk_kakao_renew(text,uuid,text) to anon, authenticated;
