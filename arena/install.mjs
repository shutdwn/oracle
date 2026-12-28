let prompt;
if(typeof window!=='undefined'){
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e});
 window.addEventListener('appinstalled',()=>{prompt=null});
 if(typeof navigator!=='undefined'&&navigator.serviceWorker&&location.protocol==='https:'){
   navigator.serviceWorker.register(new URL('../oracle-sw.js',import.meta.url)).catch(()=>{});
 }
}
export async function install(show){
 if(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone)return show('Oracle','<p>Oracle is already open as an app.</p>');
 if(prompt){
   const event=prompt;prompt=null;
   await event.prompt();const choice=await event.userChoice;
   if(choice.outcome==='accepted')return show('Install Oracle','<p>Installation requested. Your browser will finish the installation.</p>');
 }
 show('Install Oracle','<p><b>iPhone or iPad</b> · Open in Safari, tap Share and choose Add to Home Screen.</p><p><b>Android or desktop</b> · Open the browser menu and choose Install app or Add to Home screen if offered.</p><p>Save your recovery code privately first. A new app window may use a separate profile. Predictions require an internet connection.</p>');
}
