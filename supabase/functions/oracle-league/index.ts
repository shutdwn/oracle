import {createHandler} from './handler.mjs';

const root = Deno.env.get('SUPABASE_URL');
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
  || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!root || !secret) throw new Error('Missing server configuration');
const headers = new Headers({'Content-Type':'application/json', apikey:secret});
if (!secret.startsWith('sb_secret_')) headers.set('Authorization','Bearer '+secret);

Deno.serve(createHandler((body: string) => fetch(root+'/rest/v1/rpc/oracle_arena_v2', {
  method:'POST', headers, body, signal:AbortSignal.timeout(10000)
}), secret));
