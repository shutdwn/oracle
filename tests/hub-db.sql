-- SQL integration, all temporary profiles and scores roll back.
begin;
set local timezone='UTC';
do $tests$
declare a text=replace(gen_random_uuid()::text,'-','')||repeat('a',32); b text=replace(gen_random_uuid()::text,'-','')||repeat('b',32);
 cmd jsonb=jsonb_build_object('version',2,'season','zero','type','social','network',a);
 x jsonb; y jsonb; aid bigint; bid bigint; item text='test-'||left(a,16); c uuid; k uuid; m uuid;
 event_spec jsonb=jsonb_build_object('category','sports','sport','esports','question','Will the blue team win?',
 'source','https://example.org/results','rule','Only the official score counts.',
 'lock',oracle.ms(now()+interval '7 hours'),'review',oracle.ms(now()+interval '9 hours'));
begin
 insert into oracle.fixtures(id,category,kind,series,question,rule,publisher,source,locks,review)
 values(item,'sports','sport','test','test','test','test','https://example.org/',now()+interval '1 hour',now()+interval '2 hours');
 set local role service_role;
 x=public.oracle_arena_v2(a,cmd||jsonb_build_object('op','watch','id',item,'value','yes'));
 aid=(x#>>'{arena,account,id}')::bigint;
 assert x#>'{arena,hub,watched}' ? item;
 assert x#>>'{arena,hub,admin}'='false';
 y=public.oracle_arena_v2(b,cmd||jsonb_build_object('op','follow','id',aid::text,'value','yes'));
 bid=(y#>>'{arena,account,id}')::bigint;
 assert y#>>'{arena,hub,following,0,id}'=aid::text;
 assert not (y#>'{arena,hub,watched}' ? item);
 begin perform public.oracle_arena_v2(a,cmd||jsonb_build_object('op','publish','spec',event_spec,'admin',true));
 raise exception 'role escalation';exception when others then if sqlerrm<>'Not available' then raise;end if;end;
 x=public.oracle_arena_v2(a,cmd||jsonb_build_object('op','club','message','QA '||left(a,9)));
 select id into c from oracle.clubs where founder=aid;
 y=public.oracle_arena_v2(b,cmd||jsonb_build_object('op','joinClub','id',c));
 assert (select count(*)=2 from oracle.roster where club=c);
 begin perform public.oracle_arena_v2(b,cmd||jsonb_build_object('op','joinClub','id',c));
 raise exception 'repeat roster';exception when others then if sqlerrm<>'Already on a team this week' then raise;end if;end;
 x=public.oracle_arena_v2(a,cmd||jsonb_build_object('type','pick','mode','event','round',oracle.ms(now()+interval '1 hour'),'id',item,'side','yes'));
 x=public.oracle_arena_v2(a,cmd||jsonb_build_object('op','comment','id',item,'message','Play well'));
 m=(x#>>array['arena','hub','comments',item,'0','id'])::uuid;
 assert m is not null;
 begin perform public.oracle_arena_v2(b,cmd||jsonb_build_object('op','hide','id',m));
 raise exception 'unpermitted remove';exception when others then if sqlerrm<>'Not available' then raise;end if;end;
 x=public.oracle_arena_v2(a,cmd||jsonb_build_object('op','suggest','spec',event_spec));
 select id into k from oracle.suggestions where player=aid;
 y=public.oracle_arena_v2(b,cmd||jsonb_build_object('op','support','id',k,'value','yes'));
 assert exists(select 1 from oracle.support where suggestion=k and player=bid);
 reset role;
 insert into oracle.staff values(bid);
 update oracle.fixtures set review=now(),locks=now()-interval '1 minute' where id=item;
 set local role service_role;
 y=public.oracle_arena_v2(b,cmd||jsonb_build_object('op','approve','id',k));
 assert y#>>'{arena,hub,admin}'='true';
 y=public.oracle_arena_v2(b,cmd||jsonb_build_object('op','resolve','id',item,'value','yes','message','Verified final score','url','https://example.org/proof'));
 y=public.oracle_arena_v2(b,cmd||jsonb_build_object('op','hide','id',m));
 assert (select hidden from oracle.chat where id=m);
 reset role;
 perform oracle.process_operations();
 assert (select state='approved' from oracle.suggestions where id=k);
 assert (select outcome='yes' from oracle.fixtures where id=item);
 x=oracle.hub(aid,aid);
 assert x#>>'{teams,0,pts}'='1';
 assert x#>>'{trace,0,1}'='true';
 assert not has_table_privilege('authenticated','oracle.staff','insert');
 assert not has_table_privilege('service_role','oracle.staff','insert');
 assert not has_function_privilege('service_role','oracle.process_operations()','execute');
end $tests$;
rollback;
