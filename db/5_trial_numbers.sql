-- 시험으로 받은 쿠폰 가운데 아직 쓰지 않은 번호. 실제 손님 쿠폰은 보여 주지 않는다
create function public.dangoltalk_trial(p_token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s uuid := dangoltalk.shop_of(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('number', x.number, 'coupon', x.coupon) order by x.claimed_at) from (
    select c.number, d.coupon, c.claimed_at from dangoltalk.coupons c join dangoltalk.sends d on d.id = c.send_id
    where c.shop_id = s and d.mode <> 'real' and c.used_at is null and (now() at time zone 'Asia/Seoul')::date <= dangoltalk.coupon_until(d) order by c.claimed_at limit 12) x), '[]'::jsonb);
end $$;
revoke all on function public.dangoltalk_trial(text) from public;
grant execute on function public.dangoltalk_trial(text) to anon, authenticated;
