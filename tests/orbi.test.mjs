import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {portrait} from '../arena/social.mjs';
import {styledFace} from '../arena/progress.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('Orbi replaces the clock across launch surfaces and the artwork dialog',async()=>{
 const html=await read('index.html'),manifest=JSON.parse(await read('oracle.webmanifest'));
 const mark=await read('arena/mark.svg');
 assert.match(mark,/<title[^>]*>Orbi<\/title>/);
 assert.equal((html.match(/arena\/mark\.svg\?v=orbi1/g)||[]).length,2);
 assert.match(html,/class="meetOrbi"[^>]*data-do="orbi"/);
 for(const text of [html,await read('offline.html'),await read('oracle-sw.js')]){
  assert.ok(text.includes(manifest.icons[0].src));
 }
 assert.deepEqual(manifest.icons.map(i=>i.src),['./arena/orbi-192.png','./arena/orbi-512.png']);
 const app=await read('arena/app.mjs');
 const downloads=[...app.matchAll(/href="(\.\/arena\/[^"]+)" download=/g)];
 assert.equal(downloads.length,4);
 for(const [,src] of downloads)assert.ok((await readFile(new URL('../'+src,import.meta.url))).length>0);
});
test('the default seer uses Orbi and the seven other avatar IDs keep their identities',()=>{
 assert.match(portrait(0),/orbi-192\.png.*alt="Orbi"/);
 assert.match(styledFace({avatar:0,look:3,points:500}),/look1 rim.*orbiAvatar/);
 ['Fox','Ghost','Robot','Bat','Frog','Cat','Star'].forEach((label,i)=>{
  assert.ok(portrait(i+1).includes('aria-label="'+label+'"'));
  assert.doesNotMatch(styledFace({avatar:i+1,look:2}),/orbiAvatar/);
 });
});
test('mascot has a transparent square canvas for home and share cards',async()=>{
 const png=await readFile(new URL('../arena/orbi.png',import.meta.url));
 assert.equal(png.readUInt32BE(16),512);
 assert.equal(png.readUInt32BE(20),512);
 assert.equal(png[25],6);
 assert.match(await read('arena/share.mjs'),/new URL\('\.\/orbi\.png'/);
});
