import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const load=file=>readFile(new URL('../rewards/'+file,import.meta.url),'utf8');
export async function bundle() {
  const [html,style,...modules]=await Promise.all(['index.html','theme.css','core.mjs','demo.mjs','ui.mjs'].map(load));
  const js=modules.join('\n').replace(/^import .+;$/gm,'').replace(/^export /gm,'');
  return html.replace('href="../index.html"','href="https://shutdwn.github.io/oracle/"')
    .replace('<link rel="stylesheet" href="./theme.css">',()=>'<style>'+style+'</style>')
    .replace('<script type="module" src="./ui.mjs"></script>',()=>'<script>(()=>{\n"use strict";\n'+js+'\n})();</script>');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  await writeFile(process.argv[2]||'Oracle-Rewards.html',await bundle());
}
