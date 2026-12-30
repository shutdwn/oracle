import {createHandler} from './handler.mjs';

const root = Deno.env.get('SUPABASE_URL');
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
  || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!root || !secret) throw new Error('Missing server configuration');
const headers = new Headers({'Content-Type':'application/json', apikey:secret});
if (!secret.startsWith('sb_secret_')) headers.set('Authorization','Bearer '+secret);

const call=(endpoint:string)=>(body:string)=>fetch(root+'/rest/v1/rpc/'+endpoint,{
  method:'POST', headers, body, signal:AbortSignal.timeout(10000)
});
Deno.serve(createHandler(call('oracle_live_v1'), secret, call('oracle_boxes_v1')));
