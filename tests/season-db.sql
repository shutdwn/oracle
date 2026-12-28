-- Verify in a transaction. No sample player or result persists.
begin;
set local timezone='UTC';
do $$
declare a text=replace(gen_random_uuid()::text,'-','')||repeat('a',32);
 b text=replace(gen_random_uuid()::text,'-','')||repeat('b',32);
 c text=replace(gen_random_uuid()::text,'-','')||repeat('c',32);
 cmd jsonb=jsonb_build_object('version',2,'season','zero','type','state','network',a);
 x jsonb; r jsonb; host_id bigint; guest_id bigint; invite uuid; tm timestamptz;
 d date=current_date; ep timestamptz; k int;
begin
 x=public.oracle_arena_v2(a,cmd||'{"type":"avatar","avatar":3}');
 host_id=(x#>>'{arena,account,id}')::bigint;
 assert host_id>0;
 for k in 1..5 loop
   tm=d::timestamptz+(k||' minute')::interval+interval '11 sec';
   insert into oracle.matches values('flash',tm,tm+interval '2 min',tm+interval '5 min',
    '{"SOL":100,"ETH":200,"BTC":300}','{"SOL":110,"ETH":180,"BTC":300}',10);
   insert into oracle.picks values('flash',tm,host_id,'SOL','yes',tm);
 end loop;
 x=public.oracle_arena_v2(a,cmd);
 assert x#>>'{arena,rp,mine}'='30';
 assert x#>>'{arena,tasks,xp}'='75';
 assert x#>>'{arena,me,points}'='125';
 x=public.oracle_arena_v2(a,cmd||'{"type":"style","look":1}');
 assert x#>>'{arena,me,look}'='1';
 begin perform public.oracle_arena_v2(a,cmd||'{"type":"style","look":30}');raise exception 'level accepted';
 exception when others then if sqlerrm<>'Level locked' then raise;end if;end;
 x=public.oracle_arena_v2(b,cmd||jsonb_build_object('type','avatar','avatar',2,'ref',host_id));
 guest_id=(x#>>'{arena,account,id}')::bigint;
 assert (select inviter=host_id from oracle.players where id=guest_id);
 x=public.oracle_arena_v2(a,cmd||jsonb_build_object('type','duel','opponent',guest_id,'choices','ynn'));
 invite=(x#>>'{arena,createdRoom}')::uuid;
 assert invite is not null;
 r=public.oracle_arena_v2(c,cmd||jsonb_build_object('room',invite));
 assert jsonb_array_length(r#>'{arena,duels,list}')=0;
 begin perform public.oracle_arena_v2(c,cmd||jsonb_build_object('type','join','room',invite,'choices','nyy'));raise exception 'wrong guest';
 exception when others then if sqlerrm<>'Duel unavailable' then raise;end if;end;
 r=public.oracle_arena_v2(b,cmd||jsonb_build_object('type','join','room',invite,'choices','nyy'));
 assert r#>>'{arena,duels,list,0,theirs}' is null;
 assert r#>>'{arena,duels,list,0,mine}'='nyy';
 begin perform public.oracle_arena_v2(b,cmd||jsonb_build_object('type','join','room',invite,'choices','yyy'));raise exception 'repeat accepted';
 exception when others then if sqlerrm<>'Duel unavailable' then raise;end if;end;
 update oracle.rooms set starts=tm where room=invite;
 r=public.oracle_arena_v2(b,cmd);
 assert r#>>'{arena,duels,list,0,theirs}'='ynn' and r#>>'{arena,duels,list,0,a}'='3' and r#>>'{arena,duels,list,0,b}'='0';
 assert (select qualified is null from oracle.invites where id=guest_id);
 insert into oracle.picks select mode,starts,guest_id,'SOL','yes',stamped from oracle.picks where player=host_id;
 r=public.oracle_arena_v2(a,cmd);
 assert r#>>'{arena,refs,qualified}'='1' and r#>>'{arena,me,points}'='175';
 assert r#>>'{arena,rp,mine}'='30';
 update oracle.matches set closing='{"SOL":110,"BTC":300,"ETH":190}' where closing is null;
 perform oracle.roll_day(current_date+1,'{"SOL":60000000,"ETH":2000000000,"BTC":50000000000}');
 assert (select reward_points=30 and simulated>0 from oracle.scores z where z.d=current_date and player=host_id);
 assert (select paid+remainder=carry+8000000000 from oracle.days z where z.d=current_date);
end $$;
select 'ok' as status;
rollback;
