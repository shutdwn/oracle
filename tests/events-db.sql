-- Integration check. All writes are rolled back.
begin;
set local timezone='UTC';
do $test$
declare
 a text=replace(gen_random_uuid()::text,'-','')||repeat('e',32);
 b text=replace(gen_random_uuid()::text,'-','')||repeat('f',32);
 testid text='test-'||left(a,20); lk timestamptz=date_trunc('second',now()+interval '12 hours');
 cfg jsonb=jsonb_build_object('type','pick','mode','event','id',testid,'round',oracle.ms(lk),'side','yes','version',2,'season','zero','network',a);
 r jsonb; view1 jsonb; pid bigint;
begin
 assert not has_function_privilege('service_role','oracle.resolve_fixture(text,text,text,text)','execute');
 assert not has_table_privilege('anon','oracle.fixture_picks','select');
 assert not has_table_privilege('service_role','oracle.fixtures','update');
 assert not has_table_privilege('service_role','oracle.fixture_picks','update');
 insert into oracle.fixtures(id,category,kind,series,question,rule,publisher,source,locks,review)
 values(testid,'world','space','test','test','test','test','https://example.org/',lk,lk);
 set local role service_role;
 r=public.oracle_arena_v2(a,cfg);
 pid=(r#>>'{arena,me,id}')::bigint;
 assert pid is not null and r#>>'{arena,me,points}'='0';
 select v into view1 from jsonb_array_elements(r#>'{arena,fixtures}') v where v->>'id'=testid;
 assert view1->>'side'='yes' and view1->>'yes'='1' and view1->>'total'='1';
 select v into view1 from jsonb_array_elements(oracle.fixture_board(null)) v where v->>'id'=testid;
 assert view1->>'side' is null and view1->>'yes' is null and view1->>'total'='1';
 begin perform public.oracle_arena_v2(a,cfg||'{"side":"no"}');raise exception 'Duplicate';
 exception when others then if sqlerrm<>'Already sealed' then raise;end if;end;
 begin perform public.oracle_arena_v2(b,cfg||'{"side":"invalid"}');raise exception 'Bad side';
 exception when others then if sqlerrm<>'Invalid choice' then raise;end if;end;
 begin perform public.oracle_arena_v2(b,cfg||'{"round":1}');raise exception 'Bad timestamp';
 exception when others then if sqlerrm<>'Round closed' then raise;end if;end;
 reset role;
 begin perform oracle.resolve_fixture(testid,'yes','test','https://example.org');raise exception 'Early result';
 exception when others then if sqlerrm not like 'Event unavailable%' then raise;end if;end;
 lk=date_trunc('second',now()-interval '1 hour');
 update oracle.fixtures set locks=lk,review=lk where id=testid;
 begin perform public.oracle_arena_v2(b,cfg||jsonb_build_object('round',oracle.ms(lk)));raise exception 'Closed';
 exception when others then if sqlerrm<>'Round closed' then raise;end if;end;
 perform oracle.resolve_fixture(testid,'yes','test','https://example.org');
 begin perform oracle.resolve_fixture(testid,'no','test','https://example.org');raise exception 'Repeat grading';
 exception when others then if sqlerrm not like 'Event unavailable%' then raise;end if;end;
 set local role service_role;
 r=public.oracle_arena_v2(a,cfg||'{"type":"state"}');
 assert r#>>'{arena,me,points}'='50' and r#>>'{arena,me,played}'='1' and r#>>'{arena,me,wins}'='1';
 assert r#>>'{arena,rp,mine}'='0' and not exists(select 1 from oracle.results where player=pid);
 reset role;
end $test$;
rollback;
