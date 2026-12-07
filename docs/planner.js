'use strict';
const $ = id => document.getElementById(id);
const usd = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(value);
const points = value => value.toLocaleString('en-US');
const normalize = value => value.trim().replace(/\s+/g,' ').toLowerCase();
const cell = (tag,text='',className='') => {
  const node = document.createElement(tag);
  node.textContent=text;
  if(className) node.className=className;
  return node;
};
function button(text,action,className='link') {
  const node=cell('button',text,className);
  node.type='button';
  node.addEventListener('click',action);
  return node;
}
function external(text,url) {
  const link=cell('a',text,'airlink');
  link.href=url; link.target='_blank'; link.rel='noopener noreferrer';
  return link;
}
const storageKey='tripy.traveler.v1';
const initial=()=>({wallet:[],trips:[],home:'',value:1.5});
let model=initial(), activeId=null, sample=false, compared=false, timer;
try {
  const data=JSON.parse(localStorage.getItem(storageKey));
  if(data && Array.isArray(data.wallet) && Array.isArray(data.trips)) model={...model,...data};
} catch { /* Browser storage can be unavailable in private browsing. */ }
function notify(message) {
  $('status').textContent=message;
  clearTimeout(timer); timer=setTimeout(()=>{$('status').textContent='';},6500);
}
function persist(message) {
  try {localStorage.setItem(storageKey,JSON.stringify(model));notify(message);}
  catch {notify('Kept for this visit only. Browser storage is unavailable.');}
}
const airportMap=new Map(TRIP_DATA.airports.map(a=>[a[0],a]));
const airportLabel=a=>a[0]+' · '+a[1]+' — '+a[2];
const airportCode=value=>value.trim().split(/\s/)[0].toUpperCase();
function attachAirports(input,listId) {
  function suggest() {
    const query=normalize(input.value);
    const list=$(listId);
    list.replaceChildren();
    if(!query) return;
    const hits=TRIP_DATA.airports.filter(a=>a[0].toLowerCase().startsWith(query)||a[1].toLowerCase().includes(query)||a[2].toLowerCase().includes(query));
    hits.sort((a,b)=>Number(b[0].toLowerCase()===query)-Number(a[0].toLowerCase()===query));
    for(const a of hits.slice(0,15)){const o=cell('option');o.value=a[0];o.label=airportLabel(a);list.append(o);}
  }
  input.addEventListener('input',()=>{input.setCustomValidity('');suggest();});
  input.addEventListener('change',()=>{
    if(airportMap.has(airportCode(input.value))) input.value=airportCode(input.value);
    updateSearch();
  });
}
for(const [id,list] of [['origin','from-list'],['destination','to-list'],['home','home-list']]) attachAirports($(id),list);
for(const name of TRIP_DATA.programs){const o=cell('option');o.value=name;$('programs').append(o);}
const airlineCodes={'Delta SkyMiles':'DL','United MileagePlus':'UA','American Airlines AAdvantage':'AA','Southwest Rapid Rewards':'WN','Alaska Mileage Plan':'AS','JetBlue TrueBlue':'B6','British Airways Avios':'BA','Air France-KLM Flying Blue':'AF','Aeroplan':'AC','Singapore Airlines KrisFlyer':'SQ','Cathay Pacific Asia Miles':'CX','Japan Airlines Mileage Bank':'JL','All Nippon Airways Mileage Club':'NH','Emirates Skywards':'EK','Qatar Privilege Club':'QR','Etihad Guest':'EY','Turkish Airlines Miles&Smiles':'TK','Virgin Atlantic Flying Club':'VS'};
function programURL(name) {
  const entry=Object.entries(airlineCodes).find(([program])=>normalize(program)===normalize(name));
  return entry&&TRIP_DATA.airlineLinks[entry[1]];
}
function updateSearch() {
  const from=$('origin').value.trim(),to=$('destination').value.trim();
  const url=new URL('https://www.google.com/travel/flights');
  if(from && to) {
    const dates=[$('depart').value,$('return-date').value].filter(Boolean).join(' to ');
    url.searchParams.set('q','Flights from '+from+' to '+to+(dates?' '+dates:'')+' for '+($('party').value||1)+' travelers');
  }
  $('flight-search').href=url.href;
}
function moneyInput(value){return value===''?null:Number(value);}
function addQuote(q={}) {
  const group=cell('fieldset','','quote');
  group.innerHTML='<div class="row"><h3>Award quote</h3></div><div class="fields"><label>Loyalty program<input data-field="program" list="programs" required maxlength="70" placeholder="e.g. Delta SkyMiles"></label><label>Miles per traveler<input data-field="miles" type="number" min="1" max="99999999" step="1" required placeholder="e.g. 35000"></label><label>Taxes &amp; fees <small>USD per traveler</small><input data-field="fees" type="number" min="0" max="9999999" step=".01" required placeholder="e.g. 5.60"></label></div><p class="booking"></p><details><summary>Use a confirmed card transfer</summary><p class="help">Enter a rate shown by your card for this airline. Tripy rounds up to the transfer increment. Add both balances in My wallet to check funding.</p><div class="fields"><label>Card program<input data-field="bank" list="programs" maxlength="70" placeholder="e.g. Chase Ultimate Rewards"></label><label>Miles per card point<input data-field="ratio" type="number" min=".001" max="1000" step=".001" placeholder="e.g. 1"></label><label>Transfer increment <small>card points</small><input data-field="increment" type="number" min="1" max="99999999" step="1" placeholder="e.g. 1000"></label></div></details>';
  group.querySelector('.row').append(button('Remove',()=>{group.remove();invalidate();}));
  const f=key=>group.querySelector('[data-field="'+key+'"]');
  for(const key of ['program','miles','fees','bank','ratio','increment']) f(key).value=q[key]??'';
  function transferValidation() {
    const enabled=['bank','ratio','increment'].some(k=>f(k).value!=='');
    for(const k of ['bank','ratio','increment']) f(k).required=enabled;
    f('bank').setCustomValidity(enabled && normalize(f('bank').value)===normalize(f('program').value)?'Choose a separate card points program.':'');
    if(enabled) group.querySelector('details').open=true;
  }
  function refreshProgram() {
    const url=programURL(f('program').value), slot=group.querySelector('.booking');
    slot.replaceChildren(); if(url) slot.append(external('Check award space with the airline ↗',url));
    transferValidation();
  }
  group.addEventListener('input',refreshProgram);refreshProgram();
  $('quotes').append(group);
  return f('program');
}
function readTrip() {
  return {id:activeId,sample,origin:$('origin').value.trim(),destination:$('destination').value.trim(),party:Number($('party').value),depart:$('depart').value,returnDate:$('return-date').value,budget:moneyInput($('budget').value),fare:moneyInput($('fare').value),valuation:Number($('valuation').value),split:$('split').checked,quotes:[...$('quotes').children].map(group=>Object.fromEntries([...group.querySelectorAll('[data-field]')].map(n=>[n.dataset.field,n.type==='number'?moneyInput(n.value):n.value.trim()])))};
}
function invalidate(){compared=false;$('results').hidden=true;}
function loadTrip(t={}) {
  activeId=t.id??null;sample=Boolean(t.sample);
  $('trip-form').reset();$('quotes').replaceChildren();invalidate();
  for(const [id,value] of Object.entries({origin:t.origin??model.home,destination:t.destination,party:t.party??1,depart:t.depart,'return-date':t.returnDate,budget:t.budget,fare:t.fare,valuation:t.valuation??model.value})) $(id).value=value??'';
  $('split').checked=Boolean(t.split);$('example-note').hidden=!sample;
  for(const q of t.quotes??[]) addQuote(q);
  $('destination').setCustomValidity('');$('return-date').setCustomValidity('');$('return-date').min=$('depart').value;
  $('save-trip').textContent=activeId?'Update saved trip':'Save trip';updateSearch();
}
function validate(compare=false) {
  $('destination').setCustomValidity(normalize($('origin').value)===normalize($('destination').value)?'Choose a different destination.':'');
  $('return-date').setCustomValidity($('return-date').value && !$('depart').value?'Add a departure date for this round trip.':'');
  $('fare').required=compare;
  return $('trip-form').reportValidity();
}
const sampleWallet=[{name:'Delta SkyMiles',amount:70000},{name:'Air France-KLM Flying Blue',amount:20000}];
const sampleTrip={sample:true,origin:'SEA',destination:'HND',party:2,fare:920,valuation:1.5,split:true,quotes:[{program:'Delta SkyMiles',miles:35000,fees:46},{program:'Air France-KLM Flying Blue',miles:30000,fees:92}]};
function getBalance(wallet,name) {
  return wallet.find(x=>normalize(x.name)===normalize(name))?.amount??null;
}
function funding(q,seats,wallet) {
  const needed=q.miles*seats, balance=getBalance(wallet,q.program);
  if(balance===null) return {status:'unknown',spent:needed,note:'Add your '+q.program+' balance to confirm.'};
  if(needed<=balance) return {status:'ready',spent:needed,note:points(balance-needed)+' miles left in '+q.program+'.'};
  const gap=needed-balance;
  if(!q.bank) return {status:'short',spent:needed,note:points(gap)+' more '+q.program+' points needed.'};
  const bank=getBalance(wallet,q.bank), transfer=Math.ceil(gap*1000/(Math.round(q.ratio*1000)*q.increment))*q.increment;
  const credit=Math.floor(transfer*q.ratio+1e-8), note='Use '+points(balance)+' airline miles and transfer '+points(transfer)+' '+q.bank+' points for '+points(credit)+' miles.';
  if(bank===null) return {status:'unknown',spent:balance+transfer,note:note+' Add your card balance to confirm.'};
  if(bank<transfer) return {status:'short',spent:balance+transfer,note:points(transfer-bank)+' more '+q.bank+' points needed for that transfer.'};
  return {status:'ready',spent:balance+transfer,note};
}
function strategies(t) {
  const party=t.party, cashTotal=t.fare*party, wallet=t.sample?sampleWallet:model.wallet;
  const rows=[{title:'Pay cash',cash:cashTotal,spent:0,value:cashTotal,status:'ready',note:'Keep all your points.',link:$('flight-search').href}];
  for(const q of t.quotes) {
    function add(seats) {
      const f=funding(q,seats,wallet),cash=seats*q.fees+(party-seats)*t.fare;
      const cpp=f.spent?(cashTotal-cash)*100/f.spent:0;
      rows.push({...f,title:seats===party?q.program:q.program+' + cash',seats,cash,value:cash+f.spent*t.valuation/100,cpp,link:programURL(q.program)});
    }
    add(party);
    if(t.split && party>1) {
      // Keep distinct feasible splits. A transfer increment can change which split has the best value.
      for(let n=1;n<party;n++) if(funding(q,n,wallet).status==='ready') add(n);
    }
  }
  const order={ready:0,unknown:1,short:2},key=$('sort').value;
  const over=r=>t.budget!==null && r.cash>t.budget+1e-8;
  rows.sort((a,b)=>order[a.status]-order[b.status]||Number(over(a))-Number(over(b))||a[key]-b[key]||a.spent-b.spent);
  return rows;
}
function renderResults(focus=false) {
  const t=readTrip(),rows=strategies(t);
  $('results-title').textContent=t.origin+' → '+t.destination;
  $('result-context').textContent=(t.sample?'Illustrative example. ':'')+'Totals for '+t.party+' traveler'+(t.party===1?'':'s')+'. Confirmed balances and options within your cash budget appear first.';
  const list=$('options');list.replaceChildren();
  for(const [i,r] of rows.entries()){
    const over=t.budget!==null && r.cash>t.budget+.000001;
    const best=i===0 && r.status==='ready' && !over;
    const card=cell('article','','option'+(best?' best':''));
    if(best)card.append(cell('span',$('sort').value==='cash'?'Lowest cash cost':'Best overall value','tag'));
    const head=cell('div','','opt-head');head.append(cell('h3',r.title),cell('strong',usd(r.cash)+' cash','money'));card.append(head);
    const description=r.seats? r.seats+' award '+(r.seats===1?'ticket':'tickets')+(r.seats<t.party?' + '+(t.party-r.seats)+' cash':'')+' · '+points(r.spent)+' points used · '+r.cpp.toFixed(2)+'¢ per point' : t.party+' cash '+(t.party===1?'ticket':'tickets')+' · 0 points used';
    card.append(cell('p',description,'detail'),cell('p',r.note,'detail'+(r.status==='short'?' warn':'')));
    if(over) card.append(cell('p',usd(r.cash-t.budget)+' over your cash budget.','detail warn'));
    const bottom=cell('div','','opt-details');bottom.append(cell('span','Value-adjusted cost '+usd(r.value),'detail'));
    if(r.link) bottom.append(external(r.seats?'Open airline ↗':'Open Google Flights ↗',r.link));
    card.append(bottom);list.append(card);
  }
  $('results').hidden=false;compared=true;
  if(focus){$('results-title').focus({preventScroll:true});$('results').scrollIntoView({block:'start'});}
}
function saveTrip() {
  if(!validate()) return;
  const t=readTrip();t.id=activeId??crypto.randomUUID();activeId=t.id;
  const i=model.trips.findIndex(saved=>saved.id===t.id);
  if(i<0) model.trips.unshift(t);else model.trips[i]=t;
  $('save-trip').textContent='Update saved trip';persist('Trip saved to My trips.');
}
function renderTrips() {
  const list=$('saved-list');list.replaceChildren();
  if(!model.trips.length)list.append(cell('p','Your saved trips will appear here. Choose Save trip in the planner to keep a route or fare comparison.','empty'));
  for(const t of model.trips){
    const row=cell('article','','item'),info=cell('div'),actions=cell('div','','buttons');
    info.append(cell('h3',t.origin+' → '+t.destination),cell('p',[t.sample?'Example trip':'',t.depart||'Flexible dates',t.returnDate?'return '+t.returnDate:'',t.party+' traveler'+(t.party===1?'':'s')].filter(Boolean).join(' · '),'detail'));
    actions.append(button('Open',()=>{loadTrip(t);location.hash='route';if(t.fare!=null && validate(true))renderResults();},'outline'),
      button('Delete',()=>{if(confirm('Delete this saved trip?')){model.trips=model.trips.filter(x=>x.id!==t.id);if(activeId===t.id){activeId=null;$('save-trip').textContent='Save trip';}persist('Trip deleted.');renderTrips();}}));
    row.append(info,actions);list.append(row);
  }
}
const programPicker=$('home-program');
const customProgram=$('custom-program');
const homePoints=$('home-points');
const catalogNames=new Set(TRIP_DATA.programs.map(normalize));

function selectedProgram() {
  return programPicker.value === ':custom' ? customProgram.value.trim() : programPicker.value;
}

function showSelectedBalance() {
  const custom=programPicker.value === ':custom';
  $('custom-section').hidden=!custom;
  customProgram.required=custom;
  const balance=getBalance(model.wallet,selectedProgram());
  homePoints.value=balance ?? '';
  $('home-save').textContent=balance === null ? 'Save balance' : 'Update balance';
  $('home-balance-note').textContent=balance === null
    ? 'Add each program separately. Balances stay in this browser.'
    : points(balance)+' points saved for '+selectedProgram()+'.';
}

function refreshHomeWallet() {
  const total=model.wallet.reduce((sum,w)=>sum+w.amount,0);
  $('points-total').textContent=points(total);
  const count=model.wallet.length;
  $('program-count').textContent=count ? 'Across '+count+' program'+(count===1?'':'s') : 'No balances added yet';
  const selected=programPicker.value;
  const other=$('personal-programs');
  other.replaceChildren();
  for(const w of model.wallet) {
    if(!catalogNames.has(normalize(w.name))) other.append(new Option(w.name,w.name));
  }
  other.hidden=other.children.length===0;
  programPicker.value=[...programPicker.options].some(o=>o.value===selected) ? selected : '';
  showSelectedBalance();
}

function saveBalance(name,amount) {
  const existing=model.wallet.find(w=>normalize(w.name)===normalize(name));
  const canonical=TRIP_DATA.programs.find(p=>normalize(p)===normalize(name)) || name;
  if(existing) existing.amount=amount;
  else model.wallet.push({name:canonical,amount});
  persist('Saved '+points(amount)+' points for '+canonical+'.');
  renderWallet();
  if(compared) renderResults();
  return canonical;
}

programPicker.addEventListener('change',()=>{
  customProgram.value='';
  customProgram.setCustomValidity('');
  showSelectedBalance();
  if(programPicker.value===':custom') customProgram.focus();
});
customProgram.addEventListener('input',()=>{
  customProgram.setCustomValidity('');
  $('home-save').textContent='Save balance';
});
customProgram.addEventListener('change',showSelectedBalance);
$('home-balance-form').addEventListener('submit',event=>{
  event.preventDefault();
  const name=selectedProgram();
  if(!name) {
    customProgram.setCustomValidity('Enter a program name.');
    customProgram.reportValidity();
    return;
  }
  const saved=saveBalance(name,homePoints.valueAsNumber);
  const option=[...programPicker.options].find(o=>normalize(o.value)===normalize(saved));
  if(option) programPicker.value=option.value;
  showSelectedBalance();
});

function renderWallet() {
  refreshHomeWallet();
  const list=$('balances');list.replaceChildren();$('home').value=model.home;$('pref-value').value=model.value;
  if(!model.wallet.length)list.append(cell('p','Add your first balance to see which award tickets you can cover.','detail'));
  for(const w of model.wallet){
    const row=cell('div','','item'),info=cell('div'),actions=cell('div','','buttons');
    info.append(cell('h3',w.name),cell('p',points(w.amount)+' points','detail'));
    actions.append(button('Edit',()=>{$('wallet-program').value=w.name;$('wallet-points').value=w.amount;$('wallet-points').focus();}),
      button('Remove',()=>{if(confirm('Remove this points balance?')){model.wallet=model.wallet.filter(x=>x!==w);persist('Balance removed.');renderWallet();if(compared)renderResults();}}));
    row.append(info,actions);list.append(row);
  }
}
function route() {
  const anchor=location.hash.slice(1),tab=['wallet','trips'].includes(anchor)?anchor:'planner';
  for(const view of document.querySelectorAll('.view'))view.hidden=view.id!==tab;
  for(const a of document.querySelectorAll('nav a')) {
    if(a.hash==='#'+tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  document.title=({planner:'Flight planner',wallet:'My wallet',trips:'My trips'})[tab]+' · Tripy';
  if(tab==='wallet')renderWallet();if(tab==='trips')renderTrips();
  if(anchor==='route')requestAnimationFrame(()=>$('route').scrollIntoView());else window.scrollTo(0,0);
}
function newTrip() {
  loadTrip();location.hash='route';requestAnimationFrame(()=>$('origin').focus({preventScroll:true}));
}
$('example').addEventListener('click',()=>{loadTrip(sampleTrip);renderResults(true);});
for(const id of ['new-trip','end-example','trips-new']) $(id).addEventListener('click',newTrip);
$('add-quote').addEventListener('click',()=>{invalidate();addQuote().focus();});
$('trip-form').addEventListener('input',()=>{
  invalidate();$('destination').setCustomValidity('');$('return-date').setCustomValidity('');
  $('return-date').min=$('depart').value;updateSearch();
});
$('trip-form').addEventListener('submit',e=>{e.preventDefault();if(validate(true))renderResults(true);});
$('sort').addEventListener('change',()=>{if(compared)renderResults();});
$('save-trip').addEventListener('click',saveTrip);
$('wallet-form').addEventListener('submit',e=>{
  e.preventDefault();
  const name=$('wallet-program').value.trim(),amount=Number($('wallet-points').value);
  if(!name){$('wallet-program').focus();return;}
  saveBalance(name,amount);
  e.target.reset();
});
$('prefs').addEventListener('submit',e=>{
  e.preventDefault();model.home=$('home').value.trim();model.value=Number($('pref-value').value);
  if(!activeId && !sample && !$('origin').value && !$('destination').value){$('origin').value=model.home;$('valuation').value=model.value;updateSearch();}
  persist('Preferences saved for new trips.');
});
window.addEventListener('hashchange',route);
window.addEventListener('storage',event=>{
  if(event.key!==storageKey || !event.newValue)return;
  try{const newer=JSON.parse(event.newValue);if(!Array.isArray(newer.wallet)||!Array.isArray(newer.trips))return;model=newer;renderWallet();renderTrips();if(compared)renderResults();}catch{}
});
refreshHomeWallet();loadTrip();route();
