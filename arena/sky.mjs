import {coin,icon} from './art.mjs';

// All decoration lives outside the interactive card and uses the arena's own marks.
export function landscape(sky){
  if(!sky)return;
  sky.innerHTML=coin('ETH')+coin('SOL')+coin('BTC')+
    '<span class="starDisc">'+icon('spark')+'</span><i></i><i></i>';
}
