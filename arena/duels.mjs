import {icon,coin} from './art.mjs';
import {esc,stamp,medal} from './model.mjs';
const coins=['SOL','BTC','ETH'];
const directions=s=>coins.map((coin,i)=>coin+' '+(s[i]==='y'?'↗':'↘')).join(' · ');
export function duelForm(btn,rival,token){
 return `<p>Pick a direction for all three coins. Compare the opening and closing prices of the same upcoming 15-minute Flash round. Ties count as down.</p>
    ${coins.map(coin=>`<fieldset class="versus"><legend>${coin} / USD</legend>
    <label><input type="radio" name="${coin}" value="y"> ↗ Up</label><label><input type="radio" name="${coin}" value="n"> ↘ Down</label></fieldset>`).join('')}
    <p>Answers lock when submitted. Duels only affect PvP standings.</p>
    ${btn(token?'joinNow':'createNow',token?'Seal & join':rival?'Seal & challenge':'Seal & create link',token||rival||'','primary')}`;
}
export function duelsPage(a,me,now,requested,{btn,title,player,empty,pill}){
 const list=a.duels?.list||[],board=a.duels?.board||[];
 const roomCard=g=>{
   const host=g.host===me.id,expired=!g.joined&&now>=g.start;
   const canJoin=!g.joined&&!host&&!expired;
   const left=g.first,right=g.second||'Open seat';
   const status=g.answer?g.a===g.b?'Draw':(g.a>g.b)===host?'Victory':'Defeat':expired?'Expired':!g.joined?'Invitation':g.start>now?'Ready':'Settling';
   return `<article class="panel game ${requested===g.room?'featured':''}"><div class="line"><h3>${esc(left)} vs ${esc(right)}</h3>${pill(status,status==='Victory'?'live':'')}</div>
    <p>${stamp(g.start)} – ${stamp(g.start+900000,true)} UTC</p>
    ${g.mine?`<p>Your picks · ${directions(g.mine)}</p>`:''}
    ${g.answer?`<p>Opponent · ${directions(g.theirs)}</p><p>Result · ${directions(g.answer)}</p><h3>${esc(left)} ${g.a} – ${g.b} ${esc(right)}</h3>`:
       canJoin?btn('joinRoom','Accept challenge',g.room,'primary'):
       !g.joined&&!expired?btn('roomLink','Copy private link',g.room,'soft'):
       !expired?'<small>Both sets are sealed. Results will appear here.</small>':''}
    </article>`;
 };
 const selected=list.find(g=>g.room===requested);
 return title('Duels','One opponent, three calls, 15 minutes. Winner earns 3 PvP points. A draw gives 1 each.',btn('duel','Create private duel','','primary'))+
 `<div class="duelGuide panel">
  <div class="duelCoin">${coins.map(coin).join('')}</div>
  <div><h3>Pick a direction for all three</h3><p>Seal your picks and share the link before the round starts in 10–25 minutes. You can also challenge a player from their profile.</p></div>
  <a href="#ranks" class="soft">Find a rival ${icon('arrow')}</a>
 </div>
 <div class="below"><div class="rooms">
  ${requested&&!selected?empty('Waiting for your invitation. A full, expired or restricted room may be unavailable.'):''}
  ${selected?roomCard(selected):''}
  ${list.filter(g=>g!==selected).map(roomCard).join('')||(!selected?'<div class="panel placeholder">'+icon('duels')+'<h3>Your duels</h3>'+empty('Your invitations and results will appear here.')+'</div>':'')}
 </div><div class="panel"><h3>PvP leaderboard</h3>${board.map((p,i)=>`<div class="standing row"><b>${medal(i+1)}</b>${player(p)}<strong>${p.score} pts</strong><small>${p.wins}/${p.total} wins</small></div>`).join('')||empty('Waiting for the first completed duel.')}</div></div>`;
}
