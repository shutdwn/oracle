-- Two isolated players, optimistic writes, public reads and synthetic awards, all rolled back.
begin;
set local timezone='UTC';
do $tests$
declare
 a text=replace(gen_random_uuid()::text,'-','')||repeat('b',32);
 b text=replace(gen_random_uuid()::text,'-','')||repeat('c',32);
 act jsonb=jsonb_build_object('type','social','version',2,'season','zero','network',a,'op','decorate','rev',0,'value','violet.wisp.left.orb.none.fern');
 v jsonb; u jsonb; aid bigint; bid bigint; fake text='test-'||left(a,12); bad text;
begin
 assert not has_table_privilege('anon','oracle.studios','select');
 assert not has_table_privilege('authenticated','oracle.studios','insert');
 assert not has_function_privilege('authenticated','oracle.save_studio(bigint,jsonb)','execute');
 set local role service_role;
 v=public.oracle_arena_v2(a,act);
 aid=(v#>>'{arena,account,id}')::bigint;
 assert v#>>'{arena,studio,id}'=aid::text and v#>>'{arena,studio,rev}'='1';
 assert v#>>'{arena,studio,design}'=act->>'value';
 assert not ((v#>'{arena,studio}') ?| array['proof','wallet','network']);
 u=public.oracle_arena_v2(b,act||jsonb_build_object('focus',aid,'who',aid,'id',aid,'value','dawn.slime.left.lamp.none.orb'));
 bid=(u#>>'{arena,account,id}')::bigint;
 assert aid<>bid and u#>>'{arena,studio,id}'=bid::text;
 assert u#>>'{arena,visit,design}'=act->>'value';
 assert u#>>'{arena,visit,id}'=aid::text and u#>>'{arena,studio,design}'='dawn.slime.left.lamp.none.orb';
 begin perform public.oracle_arena_v2(a,act);raise exception 'stale edit';exception when others then if sqlerrm<>'Room changed. Reload before saving.' then raise;end if;end;
 foreach bad in array array['fake.wisp.left.orb.none.fern','dawn.cat.left.orb.fern.fern','violet.slime.left.orb.cup.fern','ocean.wisp.left.none.none.none','dawn.wisp.left.lamp.fern.crown','violet.fox.left.fern.none.none','dawn.slime.right.flame.none.none','dawn.cat.left.orb.fern.none','eclipse.wisp.left.none.none.none'] loop
   begin perform public.oracle_arena_v2(a,act||jsonb_build_object('rev',1,'value',bad,'points',9000,'wins',1000));raise exception 'accepted invalid or locked item';exception when others then if sqlerrm not in ('Item locked','Invalid room') then raise;end if;end;
 end loop;
 reset role;
 insert into oracle.fixtures(id,category,kind,series,question,rule,publisher,source,locks,review,outcome,settled,evidence,proof_url)
 select fake||i,'sports','sport','test','test','test','test','https://example.org',now()-interval '2 hours',now()-interval '1 hour','yes',now(),'test','https://example.org'
 from generate_series(1,3) i;
 insert into oracle.fixture_picks select fake||i,aid,'yes',now()-interval '3 hours' from generate_series(1,3) i;
 set local role service_role;
 v=public.oracle_arena_v2(a,act||'{"rev":1,"value":"ocean.cat.right.flame.cup.orb"}'::jsonb);
 assert v#>>'{arena,studio,rev}'='2';
 u=public.oracle_arena_v2(b,act||jsonb_build_object('type','state','focus',aid));
 assert u#>>'{arena,visit,design}'='ocean.cat.right.flame.cup.orb';
 assert u#>>'{arena,studio,rev}'='1';
 reset role;
end $tests$;
rollback;
