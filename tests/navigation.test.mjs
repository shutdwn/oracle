import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('home links to the shared league and both footers open the Oracle X profile safely',async()=>{
  const home=await read('index.html'), rewards=await read('rewards/index.html');
  assert.match(home,/Prediction Arena/);
  assert.match(home,/data-do="play">Play now/);
  assert.match(home,/href="\.\/classic\.html"/);
  assert.match(await read('classic.html'),/class="button rewards-entry" href="\.\/rewards\/index.html"/);
  assert.match(rewards,/location.replace\('\.\.\/index.html#play'/);
  assert.match(rewards,/data-service="league"/);
  assert.ok(rewards.includes('data-league="https://qmmamvfapvcureqbzdlm.supabase.co/functions/v1/oracle-league"'));
  assert.match(rewards,/href="\.\.\/index.html"/);
  for(const page of [home,rewards]){
    const footer=page.match(/<footer>[\s\S]*?<\/footer>/)?.[0];
    assert.ok(footer);
    assert.match(footer,/>Socials</);
    const links=[...footer.matchAll(/<a href="https:\/\/x\.com\/oracletechsol"[^>]*>/g)];
    assert.equal(links.length,1);
    assert.match(links[0][0],/target="_blank"/);
    assert.match(links[0][0],/rel="noopener noreferrer"/);
  }
  for(const block of home.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(block[1]);
});
