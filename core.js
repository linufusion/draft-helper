/* Rechenkern des Live-Draft-Helfers. Läuft im Browser (window.DC) und in Node (draft_exp.js). Keine Netzzugriffe.
   Spieler: {id,n,p:[Positionen],t,pts (Saisonpunkte in Liga-Wertung),adp,v (Wert zum Rechnen, s. prep)} */
(function(root){'use strict';
const ELIG={QB:['QB'],RB:['RB'],WR:['WR'],TE:['TE'],K:['K'],DEF:['DEF'],DL:['DL'],LB:['LB'],DB:['DB'],FLEX:['RB','WR','TE'],WRRB_FLEX:['RB','WR'],REC_FLEX:['WR','TE'],SUPER_FLEX:['QB','RB','WR','TE'],IDP_FLEX:['DL','LB','DB']};
const POS=['QB','RB','WR','TE','K','DEF','DL','LB','DB'];
const SLOTKEY={slots_qb:'QB',slots_rb:'RB',slots_wr:'WR',slots_te:'TE',slots_flex:'FLEX',slots_wrrb_flex:'WRRB_FLEX',slots_rec_flex:'REC_FLEX',slots_super_flex:'SUPER_FLEX',slots_k:'K',slots_def:'DEF',slots_dl:'DL',slots_lb:'LB',slots_db:'DB',slots_idp_flex:'IDP_FLEX'};
// Zufall mit Startwert: gleiche Eingabe -> gleiche Empfehlung
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const gauss=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(6.283185307*r());
const score=(st,sc)=>{let v=0;for(const k in st)if(sc[k])v+=st[k]*sc[k];return v};
const slotsOf=settings=>{const s=[];for(const k in SLOTKEY)for(let i=0;i<(settings[k]||0);i++)s.push(SLOTKEY[k]);return s};
// Team je Gesamtpick (1..T), Snake mit optionalem Dreh ab Runde reversal_round (3RR)
function seatAt(no,T,type,rev){const r=Math.ceil(no/T),k=(no-1)%T;if(type==='linear')return k+1;let back=r%2===0;if(rev>0&&r>=rev)back=!back;return back?T-k:k+1}
/* Vorbereitung einer Liga: Ersatz-Niveau je Position. w = Gewicht des Marktes (ADP) im Wert:
   Punkte, die der ADP-Positionsrang laut Prognosekurve bringt, gemischt mit der eigenen Prognose. */
function prep(P,L,opt){const w=opt?.w??0,use=POS.filter(p=>L.slots.some(s=>ELIG[s].includes(p)));
  P=P.filter(x=>x.p.some(p=>use.includes(p))).map(x=>({...x,p:x.p.filter(p=>use.includes(p))}));
  for(const p of use){const A=P.filter(x=>x.p[0]===p),c=A.map(x=>x.pts).sort((a,b)=>b-a);
    A.filter(x=>x.adp<999).sort((a,b)=>a.adp-b.adp).forEach((x,i)=>{x.ar=i+1;x.v=(1-w)*x.pts+w*c[i]});
    A.forEach(x=>{if(x.v==null)x.v=(1-w)*x.pts+w*Math.min(x.pts,c[Math.min(c.length-1,A.filter(y=>y.ar).length)]||0)*0.8})}
  P.sort((a,b)=>b.v-a.v);
  // Startplätze aller Teams mit den besten Spielern füllen: feste Plätze zuerst, dann Flex; der beste Übrige je Position = Ersatz-Niveau
  const used=new Set(),ord=[...L.slots].sort((a,b)=>ELIG[a].length-ELIG[b].length);
  for(const s of ord){const lv=opt?.lvl;let n=Math.round(L.T*(typeof lv==='object'?lv[s]??2:lv??2));for(const x of P){if(!n)break;if(!used.has(x)&&x.p.some(p=>ELIG[s].includes(p))){used.add(x);n--}}}
  const base={};for(const p of use){const f=P.find(x=>!used.has(x)&&x.p.includes(p));base[p]=f?f.v:0}
  // Niveau auf dem Waiver nach dem Draft
  const free={},rest=P.filter(x=>x.adp<999).sort((a,b)=>a.adp-b.adp).slice(L.T*L.R);for(const p of use){free[p]=Math.min(base[p],rest.filter(x=>x.p.includes(p)).reduce((m,x)=>Math.max(m,x.v),0)||base[p]*0.6)}
  P.forEach((x,i)=>{x.i=i;x.vor=Math.max(...x.p.map(p=>x.v-base[p]))});
  const start={};for(const p of use)start[p]=L.slots.filter(s=>ELIG[s].includes(p)).length;
  const own={};for(const p of use)own[p]=L.slots.filter(s=>s===p).length;
  return {P,L,use,base,free,start,own,ord}}
/* Beste Aufstellung: Spieler (nach Wert sortiert) der Reihe nach auf den engsten freien Platz, mit Umsetzen */
function lineup(C,R,val,fill){const S=C.ord,at=new Array(S.length).fill(null);R=[...R].sort((a,b)=>val(b)-val(a));
  const put=(x,seen)=>{for(let k=0;k<S.length;k++){if(seen&1<<k||!x.p.some(p=>ELIG[S[k]].includes(p)))continue;seen|=1<<k;if(!at[k]){at[k]=x;return seen|1<<30}}
    for(let k=0;k<S.length;k++){if(done&1<<k||!x.p.some(p=>ELIG[S[k]].includes(p)))continue;done|=1<<k;if(put(at[k],0)&1<<30){at[k]=x;return 1<<30}}return seen};
  let done=0,tot=0,n=0;const F=S.map(s=>fill?Math.max(0,...ELIG[s].filter(p=>C.free[p]!=null).map(p=>C.free[p])):0);
  for(const x of R){if(n===S.length)break;done=0;if(put(x,0)&1<<30)n++}
  for(let k=0;k<S.length;k++)tot+=Math.max(at[k]?val(at[k]):0,F[k]*0.9);
  return {at,tot}}
// Offene Pflichtplätze eines Kaders: welche Startplätze sind noch leer
const open=(C,R)=>lineup(C,R,x=>x.v).at.map((x,k)=>x?null:C.ord[k]).filter(Boolean);
/* Wert eines Spielers für einen Kader: voller Mehrwert, wenn ein passender Startplatz frei ist, sonst Bank (nimmt je Tiefe ab) */
const K0={bench:.45,bb:.6,dq:.45,d:.75,fr:.15};
function need(C,cnt,x,bb){const k=C.k||K0;let best=-1e9;for(const p of x.p){const vor=x.v-C.base[p];const have=cnt[p]||0,own=C.own[p],fx=C.start[p]-own;let m;
    // freie Flex-Plätze = Flex minus Überhang der anderen Positionen, die dort spielen dürfen
    let over=0;if(fx>0)for(const q of C.use)if(q!==p&&C.L.slots.some(s=>s!==q&&ELIG[s].includes(q)&&ELIG[s].includes(p)))over+=Math.max(0,(cnt[q]||0)-C.own[q]);
    if(have<own||have<own+fx-over)m=1;else{const d=have-Math.max(own,own+fx-over);m=p==='K'||p==='DEF'?0.02:(bb?k.bb:k.bench)*Math.pow(p==='QB'||p==='TE'?k.dq:k.d,d)*(k.pm?.[p]??1)}
    // unter Ersatz-Niveau: Abstand zum Waiver zählt, damit späte Runden noch sinnvoll ordnen
    const g=vor>0?vor*m+k.fr*(C.base[p]-C.free[p])*m:k.fr*(x.v-C.free[p])*m-(1-m)*2;best=Math.max(best,g)}return best}
const add=(cnt,x)=>{cnt[x.p[0]]=(cnt[x.p[0]]||0)+1};
const counts=R=>{const c={};R.forEach(x=>add(c,x));return c};
/* Gegner-Pick: nach ADP mit Streuung, keine unsinnigen Positionen (zweiter Kicker usw.) */
function oppPick(C,avA,cnt){for(let k=0;k<avA.length;k++){const x=avA[k];if(x.g)continue;const p=x.p[0],h=cnt[p]||0,mx=p==='K'||p==='DEF'?C.start[p]:p==='QB'||p==='TE'?C.start[p]+(C.L.R>18?2:1):C.start[p]+Math.ceil((C.L.R-C.L.slots.length)*0.7)+1;if(h<mx)return x}
  return avA.find(x=>!x.g)}
/* Eigener Pick nach Bedarf; Pflichtplätze werden rechtzeitig gefüllt */
function greedy(C,av,R,left,bb){const cnt=counts(R),op=open(C,R);const must=op.length>=left?new Set(op.flatMap(s=>ELIG[s])):null;let b=null,bs=-1e18;const seen={};
  for(const x of av){if(x.g)continue;const k=x.p.join();if((seen[k]=(seen[k]||0)+1)>1)continue;if(must&&!x.p.some(p=>must.has(p)))continue;const s=need(C,cnt,x,bb);if(s>bs){bs=s;b=x}}
  return b||av.find(x=>!x.g)}
/* Chance, dass ein Spieler nach k Picks der anderen noch da ist: ADP mit Streuung (SD0 Anteil + SD1 Picks), n-mal gezogen */
const SD0=0.25,SD1=4;
/* geprüft an 14 echten Drafts 2026 (Offense: gesagt 45/75/84 % -> 44/74/85 %); IDP-Ligen halten sich kaum an ADP, dort wird Richtung 57-95 % gestaucht */
function survive(av,k,idp,n){n=n||200;const A=av.filter(x=>x.adp<999).sort((a,b)=>a.adp-b.adp).slice(0,k*3+60),z=new Map(),r=rng(4711+k);if(k<=0)return ()=>1;
  for(let i=0;i<n;i++)A.map(x=>({x,a:x.adp*(1+SD0*gauss(r))+SD1*gauss(r)})).sort((a,b)=>a.a-b.a).slice(0,k).forEach(o=>z.set(o.x,(z.get(o.x)||0)+1));
  return x=>{const q=1-(z.get(x)||0)/n;return idp?0.57+0.38*q:q}}
/* Bedarf der Gegner: btw = Positionszahlen der Teams, die bis zum nächsten eigenen Pick dran sind. Haben sie QB/TE/K/DEF schon besetzt, bleibt so ein Spieler eher übrig (andere Positionen schwächer) */
function rivals(C,q,btw){if(!btw?.length)return q;const f={};for(const p of C.use)f[p]=btw.filter(c=>(c[p]||0)>=Math.max(1,C.own[p])).length/btw.length;
  return x=>1-(1-q(x))*(1-.5*f[x.p[0]]*(['QB','TE','K','DEF'].includes(x.p[0])?1:.4))}
/* Empfehlung: verfügbare Spieler nach Wert für diesen Kader (need). left = eigene Picks, die noch kommen (dieser mitgezählt).
   q = Chance, dass er beim nächsten eigenen Pick noch da ist (am besten über rivals): wer warten kann, rutscht nach hinten (0,6), Ersatz-Niveau bei 2 × Startplätzen.
   Geprüft an 986 echten Drafts 2021–26 (draft_exp.js REAL=1): +3,5 % Punkte gegen die Menschen davor, diese Werte noch einmal +0,5 % (6/6 Jahre).
   Das Durchspielen des restlichen Drafts je Kandidat (Test 26.12.2026) war nicht besser als diese einfache Regel.
   Kicker/Defense erst, wenn nur noch so viele eigene Picks übrig sind wie offene K-/DEF-Plätze; IDP erst ab Runde 6 (nur Ligen mit RB-Platz).
   Rückblick 2021–26: K/DEF spät ±0, IDP ab Runde 6 +0,1 % (6/6 Jahre). rd = laufende Draft-Runde (bei getauschten Picks nicht aus left ableitbar). Ohne left (Rookie-/Ergänzungsdraft) keine Sperre. */
const IDPFROM=6;
function recommend(C,av,R,left,bb,q,rd){const cnt=counts(R),op=open(C,R),must=op.length>=left&&left>0?new Set(op.flatMap(s=>ELIG[s])):null;
  const nk=op.filter(s=>s==='K'||s==='DEF').length,kd=left>nk,idp=left>0&&(rd||C.L.R-left+1)<IDPFROM&&C.L.slots.includes('RB');
  const ok=x=>{const p=x.p[0];if((p==='K'||p==='DEF')&&left>0&&kd)return false;return must?x.p.some(p=>must.has(p)):!(idp&&(p==='DL'||p==='LB'||p==='DB'))};
  return av.map(x=>{const s=need(C,cnt,x,bb);return {x,s:q&&s>0?s*(1-0.6*q(x)):s}}).map(({x,s})=>({x,s,ok:ok(x)})).sort((a,b)=>b.ok-a.ok||b.s-a.s)}
const api={ELIG,POS,score,slotsOf,seatAt,prep,lineup,open,need,counts,greedy,oppPick,recommend,rivals,survive,K0,rng,gauss};
if(typeof module!=='undefined')module.exports=api;else root.DC=api;
})(typeof window!=='undefined'?window:this);
