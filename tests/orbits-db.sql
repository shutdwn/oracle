-- Shared service checks on a populated Oracle installation. Always roll back.
begin;
set local timezone='UTC';
do $test$
declare
 a text=replace(gen_random_uuid()::text,'-','')||repeat('1',32); b text=repeat('2',32)||left(a,32);
 obj jsonb; x jsonb; r jsonb; k uuid; f text='test-'||left(a,15); prior timestamptz;
begin
 assert not has_table_privilege('anon','oracle.daily_charts','select');
 assert not has_function_privilege('authenticated','oracle.beat_state(bigint,uuid)','execute');
 insert into oracle.players(id,proof,alias) overriding system value values(91200000000001,a,'OrbiTesterA'),(91200000000002,b,'OrbiTesterB');
 insert into oracle.fixtures(id,category,kind,series,question,rule,publisher,source,locks,review)
 values(f,'world','space','Test','Test pick?','Test','Test','https://example.org',now()+interval '1h',now()+interval '2h');
 insert into oracle.fixture_picks(fixture,player,side) values(f,91200000000001,'yes');
 select starts into prior from oracle.matches where mode='flash' and closing is not null order by starts desc limit 1;
 insert into oracle.picks(mode,starts,player,event,side) values('flash',prior,91200000000001,'SOL','no');
 set local role service_role;
 obj=jsonb_build_object('type','social','network',a,'season','zero','version',2,'panel','challenge','op','beginChart','id',current_date,'value','1');
 x=public.oracle_arena_v2(a,obj);
 assert x#>>'{arena,challenge,plays,0,asset}' is not null;
 assert not (x#>'{arena,challenge,plays,0}') ?| array['finish','correct','stats','time'];
 assert (select count(*)=5 from oracle.daily_charts where d=current_date);
 r=public.oracle_arena_v2(a,obj||'{"op":"answerChart","side":"up"}');
 assert r#>>'{arena,challenge,plays,0,choice}'='up';
 assert r#>>'{arena,challenge,plays,0,finish}' is not null;
 perform oracle.play_chart(91200000000001,obj||'{"op":"answerChart","side":"down"}');
 assert oracle.chart_state(91200000000001)#>>'{plays,0,choice}'='up';
 assert jsonb_array_length(oracle.chart_state(91200000000002)->'plays')=0;
 perform oracle.play_chart(91200000000001,obj||'{"value":"2"}');
 reset role;
 update oracle.chart_plays set opened=now()-interval '12 seconds' where player=91200000000001 and slot=2;
 set local role service_role;
 perform oracle.play_chart(91200000000001,obj||'{"op":"answerChart","side":"up","value":"2"}');
 assert oracle.chart_state(91200000000001)#>>'{plays,1,choice}' is null and oracle.chart_state(91200000000001)#>>'{plays,1,finish}' is not null;
 perform oracle.save_studio(91200000000001,'{"rev":0,"value":"violet.wisp.right.orb.none.fern"}');
 begin
  perform oracle.save_studio(91200000000001,'{"rev":1,"value":"violet.drake.right.orb.none.fern"}');
  raise exception 'guard failed';
 exception when raise_exception then assert sqlerrm='Item locked'; end;
 perform oracle.heart(91200000000002,'{"id":"91200000000001","value":"yes"}');
 perform oracle.heart(91200000000002,'{"id":"91200000000001","value":"yes"}');
 assert oracle.gallery(91200000000002,91200000000001)->>'hearts'='1';
 assert oracle.gallery(91200000000002,91200000000001)->>'liked'='true';
 perform oracle.heart(91200000000002,'{"id":"91200000000001","value":"no"}');
 assert oracle.gallery(91200000000002,91200000000001)->>'hearts'='0';
 assert oracle.pick_history(91200000000002,'{}')->>'total'='0';
 x=oracle.pick_history(91200000000001,'{"filter":"active"}');
 assert x->>'total'='1' and x#>>'{rows,0,side}'='yes';
 assert oracle.pick_history(91200000000001,'{"filter":"history"}')->>'total'='2';
 k=oracle.invite_pick(91200000000001,jsonb_build_object('op','makeBeat','id',x#>>'{rows,0,ref}'));
 assert oracle.beat_state(91200000000002,k)->>'first' is null;
 perform oracle.invite_pick(91200000000002,jsonb_build_object('op','respondBeat','id',k,'side','no'));
 assert oracle.beat_state(91200000000001,k)->>'second' is null;
 reset role;
 update oracle.fixtures set outcome='yes',settled=now(),evidence='Test',proof_url='https://example.org' where id=f;
 set local role service_role;
 assert oracle.beat_state(91200000000002,k)->>'first'='yes' and oracle.beat_state(91200000000001,k)->>'second'='no';
 assert oracle.beat_state(null,k)->>'first' is null;
 assert (oracle.week_card(91200000000001,false)->>'won')::int>=1;
 assert (oracle.division_stats(91200000000001)->>'current')::int>=1;
 assert oracle.pick_history(91200000000002,'{}')->>'total'='0';
 reset role;
end $test$;
select 'ok' checks;
rollback;
