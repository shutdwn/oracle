-- All identities, rounds, receipts and configuration changes below are rolled back.
begin;
set local timezone='UTC';
do $test$
declare
 k text=encode(extensions.gen_random_bytes(32),'hex'); otherkey text=encode(extensions.gen_random_bytes(32),'hex');
 receiver text; payer text=repeat('T',44); opened jsonb; res jsonb; args jsonb;
 chosen int[]='{}'; sig text; ref text; starts_at timestamptz; side text; tester bigint=92401000000001;
begin
 assert not has_function_privilege('anon','public.oracle_boxes_v1(text,jsonb)','execute');
 assert not has_table_privilege('authenticated','oracle.box_orders','select');
 assert not has_table_privilege('service_role','oracle.box_settings','update');
 update oracle.box_settings set enabled=true returning payee into receiver;
 insert into oracle.players(id,proof,alias,wallet) overriding system value values
  (tester,k,'ShopQA1',payer),(tester+1,otherkey,'ShopQA2',repeat('V',44)),
  (tester+2,repeat('0',32)||left(k,32),'ShopQA3',null);
 starts_at=date_trunc('second',clock_timestamp())-interval '15 minutes 4 seconds';
 insert into oracle.matches(mode,starts,locks,ends,prices,closing,xp) values
 ('flash',starts_at,starts_at+interval '10 minutes',starts_at+interval '15 minutes','{"SOL":10,"BTC":8,"ETH":7}','{"SOL":11,"BTC":8,"ETH":7}',10);
 insert into oracle.picks(mode,starts,player,event,side) values
 ('flash',starts_at,tester,'SOL','yes'),('flash',starts_at,tester+1,'SOL','no'),('flash',starts_at,tester+2,'SOL','no');
 set local role service_role;
 assert oracle.crowd_stats(tester)='{"played":1,"wins":1,"best":67}'::jsonb;
 assert (oracle.crowd_stats(tester+1)->>'played')::int=0;
 assert (oracle.live_finals(null)->('flash:'||oracle.ms(starts_at))#>>'{split,SOL,total}')::int=3;
 assert not exists (select 1 from oracle.matches m where m.starts<now() and m.locks>now()
   and oracle.live_finals(null) ? (m.mode||':'||oracle.ms(m.starts)));
 begin
   perform public.oracle_boxes_v1(k,'{"op":"equip","item":2}');
   raise exception 'unearned item accepted';
 exception when raise_exception then if sqlerrm<>'Item locked' then raise;end if;end;
 for i in 1..12 loop
  args=jsonb_build_object('op','open','tier',(i+2)/3,'payer',payer,'payee',receiver,
   'blockhash',repeat('B',44),'height',100,'reference',gen_random_uuid());
  opened=public.oracle_boxes_v1(k,args);
  assert (opened->>'lamports')::bigint=(array[100000000,300000000,600000000,1500000000])[(i+2)/3];
  begin
    perform public.oracle_boxes_v1(k,args);
    raise exception 'second pending order accepted';
  exception when raise_exception then if sqlerrm<>'Check your pending order' then raise;end if;end;
  sig=repeat(substr('abcdefghijkm',i,1),88);
  args=jsonb_build_object('op','settle','order',opened->>'order','reference',opened->>'reference','signature',sig);
  begin
   perform public.oracle_boxes_v1(otherkey,args);
   raise exception 'wrong buyer';
  exception when raise_exception then if sqlerrm<>'Order unavailable' then raise;end if;end;
  if i=2 then
    begin
      perform public.oracle_boxes_v1(k,args||jsonb_build_object('signature',repeat('a',88)));
      raise exception 'duplicate accepted';
    exception when unique_violation then null;end;
  end if;
  res=public.oracle_boxes_v1(k,args);
  assert (res->>'item')::int not in (select unnest(chosen));
  assert public.oracle_boxes_v1(k,args)=res;
  chosen=array_append(chosen,(res->>'item')::int);
 end loop;
 assert cardinality(chosen)=12;
 perform public.oracle_boxes_v1(k,'{"op":"equip","item":12}');
 assert (select item from oracle.orbi_styles where buyer=tester)=12;
 perform public.oracle_boxes_v1(k,'{"op":"equip","item":0}');
 assert not exists(select 1 from oracle.orbi_styles where buyer=tester);
 begin
   perform public.oracle_boxes_v1(k,jsonb_build_object('op','open','tier',1,'payer',payer,'payee',receiver));
   raise exception 'complete tier accepted';
 exception when raise_exception then if sqlerrm<>'Collection complete' then raise;end if;end;
end $test$;
select 'passed' test;
rollback;
