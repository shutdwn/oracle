-- Transactional integration check. All example changes roll back.
begin;
set local timezone='UTC';
insert into oracle.matches values ('flash',date_trunc('milliseconds',now())-interval '2 min',now()+interval '8 min',now()+interval '13 min','{"SOL":100,"ETH":200,"BTC":300}',null,10);
set local role service_role;
do $$
declare a text=replace(gen_random_uuid()::text,'-','')||repeat('b',32); b text=repeat('c',64);
 payload jsonb=jsonb_build_object('type','pick','version',2,'mode','flash','id','SOL','side','yes','round',oracle.ms(date_trunc('milliseconds',now())-interval '2 min'),'network',repeat('f',64));
 x jsonb; r jsonb; tag text; n bigint;
begin
 x=public.oracle_arena_v2(a,payload);
 assert x#>>'{arena,me,entries}'='1';
 n=(x#>>'{arena,me,id}')::bigint;
 assert oracle.social_counts(n,'flash',date_trunc('milliseconds',now())-interval '2 min')#>>'{SOL,side}'='yes';
 r=public.oracle_arena_v2(b,jsonb_build_object('type','state','version',2,'focus',n));
 assert r#>'{arena,matches,flash,votes,SOL}' is null;
 assert r#>>'{arena,focus,id}'=n::text;
 begin perform public.oracle_arena_v2(a,payload);raise exception 'duplicate allowed';
 exception when others then if sqlerrm<>'Already sealed' then raise;end if;end;
 begin perform public.oracle_arena_v2(a,payload||'{"round":1}');raise exception 'outdated allowed';
 exception when others then if sqlerrm<>'Round closed' then raise;end if;end;
 r=public.oracle_arena_v2(a,payload||'{"type":"avatar","avatar":6}');
 assert r#>>'{arena,me,avatar}'='6';
 tag=public.oracle_arena_v2(a,payload||'{"type":"challenge"}')->>'nonce';
 r=public.oracle_arena_v2(a,payload||jsonb_build_object('type','verify','address',repeat('H',44),'nonce',tag));
 assert r#>>'{arena,me,verified}'='true';
 begin perform public.oracle_arena_v2(a,payload||jsonb_build_object('type','verify','address',repeat('H',44),'nonce',tag));
 raise exception 'replay allowed';exception when others then if sqlerrm<>'Link expired' then raise;end if;end;
end $$;
reset role;
update oracle.matches set closing='{"SOL":110,"BTC":300,"ETH":190}' where closing is null;
select oracle.roll_day(current_date+1,'{"SOL":60000000,"ETH":2000000000,"BTC":50000000000}');
do $$ begin
 assert exists(select 1 from oracle.scores s join oracle.players p on s.player=p.id
 where p.wallet=repeat('H',44) and s.extra=10 and s.simulated>0);
 assert (select paid+remainder=carry+8000000000 from oracle.days where d=current_date);
end $$;
select 'verified' as result;
rollback;
