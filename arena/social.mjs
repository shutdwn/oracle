import {icon} from './art.mjs';
import {stamp,esc,fmt} from './model.mjs';
const ago=ms=>stamp(ms)+' UTC';
export const buttonIcon=(key)=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${({watch:'M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5Z',talk:'M4 4h16v13h-9l-5 4v-4H4ZM8 9h8M8 12h5',trend:'M3 18l7-7 4 4 7-9m-6 0h6v6',cup:'M6 4h12v3a6 6 0 0 1-12 0ZM6 6H2q0 6 6 6m10-6h4q0 6-6 6M12 13v7M7 20h10',users:'M14 20v-3q0-4-6-4t-6 4v3M11 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M17 5a3 3 0 0 1 0 6m1 3q4 0 4 6',fire:'M12 2c0 6-6 6-5 11-2-1-2-3-2-3-5 16 20 16 14 1-1 2-2 3-3 3 1-5-1-9-4-12Z'})[key]}"/></svg>`;
export function score(p){
 // Bayesian hit rate with a neutral four-pick prior.
 return p.played?Math.round(100*(p.wins+2)/(p.played+4)):null;
}
export function portrait(index=0,look=0){
 const i=Number(index)%8;
 if(i===0)return '<img class="pixelFace orbiAvatar" src="./arena/orbi-192.png" width="48" height="48" alt="Orbi">';
 const shapes=[
 null,'M2 2h2v2h2v1h4V4h2V2h2v10h-2v2H4v-2H2z',
 'M3 4h2V2h6v2h2v10l-2-2-3 2-3-2-2 2z','M2 5h3V3h6v2h3v7H2zM7 1h2v2H7zM4 12h3v2H4zm5 0h3v2H9z',
 'M1 4h3v2h2V4h4v2h2V4h3v5h-2v3h-2v2H5v-2H3V9H1z','M2 6h2V3h2V2h4v1h2v3h2v6h-2v2H4v-2H2z',
 'M2 5h2V2h2v3h4V2h2v3h2v6h-2v3H4v-3H2z','M2 7h1V5h2V3h6v2h2v2h1v6H2zM6 1h4v2H6z'];
 const colors=['#713cff','#e26627','#8658d7','#1677c1','#ce3487','#187755','#ae4ccf','#a76d00'];
 const dark='#21183d',accent=look?colors[(Math.ceil(look/5)+i)%8]:colors[i];
 return `<svg class="pixelFace" role="img" aria-label="${['Orbi','Fox','Ghost','Robot','Bat','Frog','Cat','Star'][i]}" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="${dark}" d="${shapes[i]}" transform="translate(0 1)"/><path fill="${accent}" d="${shapes[i]}"/><path fill="${i===5?'#aeffc0':'#fff'}" d="M4 7h3v3H4zm5 0h3v3H9z"/><path fill="${dark}" d="M5 8h2v2H5zm4 0h2v2H9zM7 11h2v1H7z"/><path fill="#ffffffab" d="M6 5h3v1H6z"/><path fill="${i%2?'#fce174':'#60ffd4'}" d="M3 10h2v1H3zm8 0h2v1h-2z"/></svg>`;
}
export function trend(fixtures,time){
 return fixtures.filter(e=>!e.outcome&&e.lock>time)
 .sort((a,b)=>b.total-a.total||a.lock-b.lock);
}
export function publicLink(p){return `<a href="#player/${p.id}">@${esc(p.alias)}</a>`}
export function statsPanel(p,h,mine,btn){
 const data=p.id&&h.person===p.id?h.trace||[]:[];
 const count=data.length;let good=0;
 const pts=data.map(([,hit],i)=>{if(hit)good++;return [8+(i/(Math.max(1,count-1)))*354,84-76*good/(i+1)]});
 const line=pts.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
 const chart=count?`<svg class="formLine" viewBox="0 0 370 92" role="img" aria-label="${count} recent calls, ${good} correct">
 <path d="M8 8H362M8 46H362M8 84H362" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
 <polyline fill="none" stroke="currentColor" stroke-width="2.4" points="${line}"/>
 ${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3.6" fill="var(--${data[i][1]?'gain':'loss'})"><title>${ago(data[i][0])} · ${data[i][1]?'Correct':'Miss'}</title></circle>`).join('')}</svg>`:'<small>Your graph appears after settlement.</small>';
 const followed=h.following?.some(x=>x.id===p.id);
 const awards=[['Scout',p.wins>=1,'1 win'],['Flame',p.best>=3,'3 in a row'],['Violet',p.wins>=10,'10 wins'],['Crown',p.best>=7,'7 in a row']];
 return `<div class="socialPair"><section class="panel skillScore">
 <div class="line"><h3>Predictor Score</h3><b>${score(p)??'—'} <small>/ 100</small></b></div>
 <small>Accuracy adjusted for sample size. Starts with two virtual hits and two misses.</small>
 <div class="line"><strong>Recent accuracy</strong><span>${count?good+' / '+count:'No results'}</span></div>${chart}
 <small>Running hit rate over the last ${count||30} settled picks · Green means correct</small></section>
 <section class="panel"><div class="line"><h3>Oracle Prestige</h3>${p.streak>=3?`<span class="hot">${buttonIcon('fire')}${p.streak} streak</span>`:''}</div>
 <div class="prestige">${awards.map(([name,on,desc],i)=>`<div class="${on?'won':''}"><span>${portrait(i*2+1)}</span><b>${name}</b><small>${desc}</small></div>`).join('')}</div>
 <div class="line"><span>${h.person===p.id?(h.followers||0)+' followers':''}</span>${mine?'<a href="#following">Following · '+(h.following?.length||0)+' →</a>':btn('follow',followed?'Unfollow':'Follow',p.id,followed?'soft':'primary')}</div>
 <small>Badges appear automatically. XP rank sets the avatar frame.</small></section></div>`;
}
export function championships(h,me,btn){
 const teams=h.teams||[],mine=teams.find(t=>t.mine),owned=teams.find(t=>t.owner);
 const players=(h.cup||[]).map(p=>`<div class="line row"><span><b>#${p.place}</b> ${publicLink({...p,id:p.player})}</span><strong>${p.wins} pts <small>${p.played} counted</small></strong></div>`).join('');
 return `<div class="panel cupBanner"><div class="eyebrow">${buttonIcon('cup')} WEEKLY TOURNAMENT</div><h2>Oracle Championship</h2>
 <p>Each hit scores one point. Only the first seven results each UTC day count. Ties favor fewer calls, then the earlier profile.</p><b>Next reset · ${h.weekEnd?ago(h.weekEnd):'Monday 00:00 UTC'}</b>
 ${h.champion?`<p>Last week’s champion · @${esc(h.champion.alias)} · ${h.champion.wins} pts</p>`:''}</div>
 <div class="below championship"><div class="panel"><h3>Individual standings</h3>${players||'<p>Waiting for the first results.</p>'}</div>
 <div class="panel"><div class="line"><h3>Teams</h3>${!mine&&!owned?btn('clubForm','Create team','','primary'):''}</div>
 <p>Up to five members. Join one team per week. Only championship picks made after joining earn team points. Rosters reopen Monday.</p>
 ${teams.map((t,i)=>`<div class="team ${t.mine?'mine':''}"><div class="line"><strong>#${i+1} ${esc(t.name)} ${t.mine?'· Yours':''}</strong><b>${t.pts} pts</b></div>
 <div class="line"><span>${t.people.length} / 5</span>${!mine&&t.people.length<5?btn('joinForm',t.owner?'Rejoin':'Join',t.id,'soft'):''}</div>
 ${t.people.map(p=>`<div class="line">${publicLink(p)}<small>${p.pts} pts</small></div>`).join('')}</div>`).join('')||'<small>No teams yet.</small>'}</div></div>`;
}
export function following(h){
 return '<section class="panel"><h2>Following</h2><p>Follow a player from their public profile to track their XP and win streak.</p>'+
 ((h.following||[]).map(p=>`<div class="line row">${publicLink(p)}<b>${fmt(p.points)} XP · ${p.streak} streak</b></div>`).join('')||'<a href="#ranks">Explore the leaderboard →</a>')+'</section>';
}
export function socialStrip(fixtures,h,btn,time){
 const challenge=fixtures.find(f=>f.kind==='dota'&&f.lock>time&&!f.outcome);
 const live=fixtures.filter(e=>isLive(e,h,time)).length;
 return `<div class="pulseRow">
 ${challenge?`<button class="challenge" data-do="eventInfo" data-val="${challenge.id}">${buttonIcon('fire')}<span><b>Daily Challenge · +${challenge.xp} XP</b><small>${esc(challenge.question)}</small></span>${icon('right')}</button>`:''}
 <a href="#cup">${buttonIcon('cup')}<span>Championship<small>Teams &amp; solo</small></span></a>
 <a href="#play/live">${icon('activity')}<span>Live Events<small>${live} in progress</small></span></a>
 <a href="#play/saved">${buttonIcon('watch')}<span>Watchlist<small>${h.watched?.length||0} saved</small></span></a></div>`;
}
export function isLive(e,h,time){
 return !e.outcome&&((h.live?.[e.id]?.at>time-300000)||(['space','dota'].includes(e.kind)&&time>=e.lock&&time<e.lock+86400000));
}
export function conversation(e,h,me,btn){
 const rows=h.comments?.[e.id]||[];
 return `<h3>${esc(e.question)}</h3><p>Public discussion · Latest 15 comments</p>
 <label for="commentBox">Your comment</label><textarea id="commentBox" maxlength="280" rows="3" placeholder="Share your reasoning without links"></textarea>
 <div class="line"><small>One prediction required</small>${btn('comment','Post comment',e.id,'primary')}</div>
 ${rows.map(c=>`<div class="chatPost"><div class="line">${publicLink({...c,id:c.player})}<small>${ago(c.at)}</small></div><p>${esc(c.body)}</p>${h.admin||c.player===me.id?btn('hide','Remove',c.id,'link'):''}</div>`).join('')||'<p>No comments yet.</p>'}`;
}
export function proposalForm(admin,btn){
 return `<p>Use an official, public HTTPS source. State precisely what counts as Yes.</p>
 <label>Category<select id="topic"><option value="world">Global Events</option><option value="sport">Sports</option><option value="esports">Esports</option></select></label>
 <label>Question<textarea id="question" rows="2" maxlength="150" placeholder="Will …?"></textarea></label>
 <label>Resolution rule<textarea id="rule" rows="3" maxlength="350"></textarea></label>
 <label>Source URL<input type="url" id="proof" maxlength="240" placeholder="https://…"></label>
 <label>Close entries (UTC)<input type="datetime-local" id="closing"></label><label>Review after (UTC)<input type="datetime-local" id="review"></label>
 <p>${admin?'Allow at least five minutes before lock.':'One proposal per UTC day. Allow at least two hours before lock.'}</p>
 ${btn(admin?'publish':'suggest',admin?'Queue publication':'Submit proposal','','primary')}`;
}
export function communityBoard(h,btn,admin=false){
 return `<section class="panel userMarkets"><div class="line"><h3>Community Markets</h3>${btn(admin?'publisher':'proposeEvent',admin?'New event':'Suggest event','','primary')}</div>
 <p>Vote on questions. A moderator reviews the rules and source before publication.</p>
 ${(h.proposals||[]).map(x=>`<div class="marketProposal"><small>${esc(x.spec.category)} · @${esc(x.alias)} · Locks ${ago(x.spec.lock)}</small><h3>${esc(x.spec.question)}</h3>
 <p>${esc(x.spec.rule)}</p><a href="${esc(x.spec.source)}" rel="noopener noreferrer" target="_blank">Source ↗</a> · Review ${ago(x.spec.review)}
 <div class="line"><b>${x.votes} votes</b><div class="actions">${admin?btn('reject','Reject',x.id)+btn('approve','Publish',x.id,'primary'):btn('support',x.supported?'Undo vote':'Vote',x.id,'soft')}</div></div></div>`).join('')||'<small>No proposals waiting for review.</small>'}</section>`;
}
export function moderation(a,btn,time){
 const h=a.hub;
 if(!h?.admin)return '<div class="panel">This page is restricted to moderators.</div>';
 const cards=a.fixtures.filter(e=>!e.outcome&&!['dota','space','nhl'].includes(e.kind));
 return `<h2>Event administration</h2><p>Changes are checked on the server and processed every minute. Results are final.</p>`+communityBoard(h,btn,true)+
 `<section class="panel history"><h3>Manual verification</h3>${cards.map(e=>`<div class="line row"><div><b>${esc(e.question)}</b><small>Review ${ago(e.review)}</small></div>${btn('resolveForm',e.review>time?'Inspect / void':'Review result',e.id,'soft')}</div>`).join('')||'<p>No open events.</p>'}</section>
 <section class="panel history"><h3>Recent operations</h3>${(h.ops||[]).map(o=>`<div class="line row"><small>${ago(o.at)} · ${esc(o.op)}</small><b>${esc(o.result||'Queued')}</b></div>`).join('')||'<p>No changes yet.</p>'}</section>`;
}
export function resolutionForm(e,time,btn){
 return `<h3>${esc(e.question)}</h3><p>${esc(e.rule)}</p><a href="${esc(e.source)}" rel="noopener noreferrer" target="_blank">Open official source ↗</a>
 <label>Result<select id="verdict"><option value="">Choose result</option>${time>=e.review?'<option value="yes">Yes</option><option value="no">No</option>':''}<option value="void">Void</option></select></label>
 <label>Public explanation<input id="note" maxlength="350"></label><label>Evidence URL<input type="url" id="proof" maxlength="240"></label>
 <p>This action is final. Void removes the question from scoring.</p>${btn('resolve','Queue final result',e.id,'primary')}`;
}
