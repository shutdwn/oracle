-- Use only on an isolated test database with an open UTC day and no existing players.
begin;
set local role service_role;
do $$
declare
 a text=repeat('a',64);b text=repeat('b',64); r jsonb; t jsonb;
begin
 r=public.oracle_request_v1(a,'{"type":"rename","alias":"TesterAlpha"}');t=jsonb_build_object('round',r#>'{round,start}');
 r=public.oracle_request_v1(a,t||'{"type":"pick","id":"SOL","side":"yes"}');
 r=public.oracle_request_v1(b,t||'{"type":"pick","id":"SOL","side":"no"}');
 assert (r->>'participants')::int>=2 and r#>>'{mine,SOL,side}'='no';
 assert r->'league' @> '[{"alias":"TesterAlpha","me":false}]';
 assert public.oracle_request_v1(repeat('c',64),'{}')->'mine'='{}';
 assert public.oracle_request_v1(a,'{"type":"restore"}')#>>'{mine,SOL,side}'='yes';
 begin
 perform public.oracle_request_v1(a,t||'{"type":"pick","id":"SOL","side":"no"}');
 raise exception 'duplicate accepted';exception when others then if sqlerrm<>'Already sealed' then raise;end if; end;
 begin
 perform public.oracle_request_v1(b,'{"round":1,"type":"pick","id":"BTC","side":"yes"}');
 raise exception 'stale accepted';exception when others then if sqlerrm<>'Round closed' then raise;end if; end;
 r=public.oracle_request_v1(a,t||'{"type":"propose","asset":"SOL","shift":3}');
 r=public.oracle_request_v1(b,t||'{"type":"vote","id":"SOL_3"}');
 assert r#>>'{proposals,0,votes}'='2';
end $$;
reset role;
select oracle.roll_day(current_date+1,'{"SOL":80000000,"BTC":50000000000,"ETH":2000000000}');
set local role service_role;
select r->'points' as points, r->'balance' as simulated,r->'allTime' as standings, r#>'{round,events,3}' as bonus,
r#>'{history,0,mine}' as history,public.oracle_request_v1(repeat('b',64),'{"type":"audit"}')#>'{rounds,0,outcomes}' as audit
from (select public.oracle_request_v1(repeat('a',64),'{}') r) t;
rollback;
