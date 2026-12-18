import { fields, active, ledger, cents } from './schema.js';

const $ = selector => document.querySelector(selector);
const names = { home:'Overview', properties:'Properties', leases:'Tenants & leases', payments:'Rent tracker',
  expenses:'Expenses', tasks:'Work orders', suppliers:'Suppliers', assets:'Assets' };
const singular = { properties:'property', leases:'lease', payments:'payment', expenses:'expense', tasks:'work order', suppliers:'supplier', assets:'asset' };
const icons = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'M3 21V8l9-6 9 6v13h-7v-8h-4v8Z',
  'M16 21v-3a6 5 0 0 0-12 0v3 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M18 4q5 3 0 6 M19 14q3 1 2 6',
  'M2 5h20v14H2z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  'M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2Z M9 9h6M9 14h4',
  'M8 4H4v18h16V4h-4 M8 2h8v5H8z M8 14l3 3 5-6',
  'M2 17V5h12v12H8 M14 9h4l4 5v3h-2 M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  'M3 7l9-5 9 5v10l-9 5-9-5Z M3 7l9 5 9-5 M12 12v10'
];
let data, demo, view = 'home', query = '', editing, busy = false;
function day(offset=0) {
  const date = new Date();
  date.setDate(date.getDate()+offset);
  return new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
let month = day().slice(0,7);
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money = n => '$' + (n/100).toLocaleString('en-US',{ minimumFractionDigits:n%100 ? 2 : 0, maximumFractionDigits:2 });
const dateLabel = d => new Date(d+'T12:00').toLocaleDateString('en-US',{ month:'short', day:'numeric', year:d.slice(0,4)===day().slice(0,4)?undefined:'numeric' });
const lookup = (group,id) => data[group].find(row => row.id===id);
function label(group,id) {
  const row = lookup(group,id);
  return !row ? '' : group==='leases' ? row.name+' · '+label('properties',row.property)+' #'+row.unit+' · '+row.start : row.name;
}
async function api(url,method,body) {
  const response = await fetch('/api/'+url, method ? { method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : {});
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  if (result.data) ({ data, demo } = result);
  return result;
}
const badge = (value,tone='') => '<span class="badge '+tone+'">'+esc(value)+'</span>';
const empty = text => '<p class="empty">'+text+'</p>';
const link = (group,text) => '<button data-view="'+group+'">'+text+' →</button>';
const card = (title,group,body) => '<section><header><h2>'+title+'</h2>'+link(group,'View all')+'</header>'+body+'</section>';
const row = (group,item,title,detail,right) =>
  '<button class="row" data-edit="'+group+'" data-id="'+item.id+'"><span><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small></span>'+right+'</button>';
function summary(group,item) {
  const p = label('properties',item.property);
  switch(group) {
    case 'properties': {
      const used = data.leases.filter(l => l.property===item.id && active(l,day())).length;
      return row(group,item,item.name,item.address,badge(used+' / '+item.units+' occupied', used<item.units?'gold':''));
    }
    case 'leases': return row(group,item,item.name,p+' · Unit '+item.unit+' · '+money(cents(item.rent))+'/mo',
      badge((item.start>day()?'Starts '+dateLabel(item.start):item.end<day()?'Ended '+dateLabel(item.end):'Ends '+dateLabel(item.end)),item.end<=day(60)?'gold':''));
    case 'tasks': return row(group,item,item.name,p+' · '+item.priority+' priority · '+item.status,
      badge(item.status==='Completed'?'Done':item.due===day()?'Today':dateLabel(item.due),item.status==='Completed'?'':item.due<day()?'red':item.due===day()?'gold':''));
    case 'expenses': return row(group,item,item.name,p+' · '+dateLabel(item.date),money(cents(item.amount)));
    case 'payments': return row(group,item,label('leases',item.lease),dateLabel(item.date)+' · '+item.method,money(cents(item.amount)));
    case 'assets': return row(group,item,item.name,p+' · '+item.serial,item.warranty?badge('Warranty '+dateLabel(item.warranty),item.warranty<day()?'gold':''):'');
    case 'suppliers': return row(group,item,item.name,item.trade,esc(item.phone));
  }
}
const sorted = (rows,key) => [...rows].sort((a,b)=>a[key].localeCompare(b[key]));
function rentRows(rows) {
  return rows.map(({lease:l,paid,balance}) => row('leases',l,l.name,label('properties',l.property)+' #'+l.unit+' · '+money(paid)+' of '+money(cents(l.rent)),
    badge(balance>0?money(balance)+' left':balance<0?money(-balance)+' credit':'Paid',balance>0?'gold':''))+
    (balance>0?'<button class="pay" data-pay="'+l.id+'">+ Record payment</button>':'')).join('');
}
function overview() {
  const current = day().slice(0,7);
  const rents = ledger(data,current);
  const unpaid = rents.filter(r=>r.balance>0);
  const tasks = sorted(data.tasks.filter(t=>t.status!=='Completed'),'due');
  const renewals = sorted(data.leases.filter(l=>active(l,day()) && l.end<=day(60)),'end');
  const total = data.properties.reduce((s,p)=>s+p.units,0);
  const used = data.leases.filter(l=>active(l,day())).length;
  const stats = [
    ['payments','Rent collected',money(rents.reduce((s,r)=>s+r.paid,0)),money(unpaid.reduce((s,r)=>s+r.balance,0))+' outstanding'],
    ['properties','Occupancy',total?Math.round(100*used/total)+'%':'—',used+' of '+total+' units'],
    ['expenses','Expenses',money(data.expenses.filter(e=>e.date.startsWith(current)).reduce((s,e)=>s+cents(e.amount),0)),'Paid this month'],
    ['tasks','Open work orders',tasks.length,tasks.filter(t=>t.due<day()).length+' overdue']
  ];
  if (!total) return '<section class="welcome"><h2>Add your first property</h2><p>Start with a name, an address and a unit count. Then add leases or schedule work.</p></section>';
  return '<div class="metrics">'+stats.map(([g,t,v,d])=>'<button data-view="'+g+'">'+t+'<b>'+v+'</b><small>'+d+'</small></button>').join('')+
    '</div><div class="grid">'+card('Maintenance queue','tasks',tasks.slice(0,5).map(t=>summary('tasks',t)).join('')||empty('No open work orders.'))+
    '<div>'+card('Rent outstanding','payments',rentRows(unpaid.slice(0,3))||empty('No outstanding balances.'))+
    card('Leases ending in 60 days','leases',renewals.slice(0,4).map(l=>summary('leases',l)).join('')||empty('No upcoming renewals.'))+'</div></div>';
}
function list() {
  const filter = item => [ ...Object.values(item), label('properties',item.property), label('leases',item.lease), label('suppliers',item.supplier) ]
    .join(' ').toLowerCase().includes(query.toLowerCase());
  let rows = data[view].filter(filter);
  let before = '';
  if(view==='tasks') rows = sorted(rows,'due').sort((a,b)=>Number(a.status==='Completed')-Number(b.status==='Completed'));
  if(view==='leases') rows = sorted(rows,'end');
  if(view==='payments') {
    const rents = ledger(data,month).filter(r=>filter(r.lease));
    before = '<section><h2>Monthly balances</h2><small>Full rent for each lease touching this month. No proration.</small>'+
      (rentRows(rents)||empty('No matching leases.'))+'</section>';
    rows = rows.filter(r=>r.month===month);
  }
  if(view==='expenses') rows = rows.filter(r=>r.date.startsWith(month));
  $('#results').innerHTML = before+'<section><h2>'+(view==='payments'?'Payments received':names[view])+' · '+rows.length+'</h2>'+
    (rows.map(r=>summary(view,r)).join('')||empty('No matching records.'))+'</section>';
}
function render() {
  $('nav').innerHTML = Object.entries(names).map(([g,title],i)=>'<button data-view="'+g+'" class="'+(g===view?'selected':'')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'+title+'</button>').join('');
  $('#storage').innerHTML = demo?'Demo · resets on restart':'Local database<button id="backup">Back up now</button>';
  $('h1').textContent = view==='home'?'Portfolio overview':names[view];
  $('#date').textContent = (demo?'Demo • ':'')+new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  $('#add').textContent = '+ New '+singular[target()];
  if(view==='home') $('#page').innerHTML = overview();
  else {
    $('#page').innerHTML = '<div class="tools"><input type="search" aria-label="Search" placeholder="Search records" value="'+esc(query)+'">'+
      (['payments','expenses'].includes(view)?'<input type="month" aria-label="Month" value="'+month+'">':'')+'</div><div id="results"></div>';
    list();
  }
}
function target() { return view==='home' ? data.properties.length?'tasks':'properties' : view; }
function edit(group,item={}) {
  const defaults = { units:1, month, start:day(), date:day(), due:day() };
  const form = $('form');
  let missing;
  $('#inputs').innerHTML = Object.entries(fields[group]).map(([key,[title,type='text',optional]])=>{
    const val = item[key] ?? defaults[key] ?? '';
    const attr = ' name="'+key+'" '+(optional?'':'required');
    let control;
    if(Array.isArray(type) || Object.hasOwn(fields,type)) {
      const options = Array.isArray(type)?type.map(v=>[v,v]):data[type].map(r=>[r.id,label(type,r.id)]);
      if(!options.length && !optional) missing=type;
      if(optional || !Array.isArray(type)) options.unshift(['','Select…']);
      control = '<select'+attr+'>'+options.map(([v,t])=>'<option value="'+esc(v)+'" '+(v===val?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>';
    } else if(type==='textarea') control='<textarea maxlength="4000"'+attr+'>'+esc(val)+'</textarea>';
    else control='<input '+(type==='money'?'type="number" min="0" step="0.01"':type==='count'?'type="number" min="1"':'type="'+type+'" maxlength="180"')+attr+' value="'+esc(val)+'">';
    return '<label>'+title+(optional?' (optional)':'')+control+'</label>';
  }).join('');
  if(missing) {
    $('#notice').textContent='Add a '+singular[missing]+' first.';
    return edit(missing);
  }
  editing={group,item};
  $('dialog h2').textContent=(item.id?'Edit ':'New ')+singular[group];
  $('#remove').hidden=!item.id;
  $('#error').textContent='';
  $('dialog').showModal();
}
async function save(remove) {
  if(busy) return;
  const {group,item}=editing;
  if(remove && !confirm('Delete this '+singular[group]+'?')) return;
  busy=true;
  try {
    await api(group,remove?'DELETE':'POST',{id:item.id,version:item.version,...Object.fromEntries(new FormData($('form')))});
    $('dialog').close();
    $('#notice').textContent=(remove?'Deleted':'Saved')+(demo?' in demo.':' locally.');
    render();
  } catch(error) { $('#error').textContent=error.message; }
  finally { busy=false; }
}
$('form').onsubmit=e=>{ e.preventDefault(); save(false); };
$('dialog').oncancel=e=>{ if(busy)e.preventDefault(); };
document.addEventListener('click',async e=>{
  const button=e.target.closest('button');
  if(!button || busy || !data) return;
  const {view:next,edit:group,id,pay}=button.dataset;
  if(next) {
    view=next; query=''; month=day().slice(0,7); $('#notice').textContent=''; render(); window.scrollTo(0,0);
  }
  if(group) edit(group,lookup(group,id));
  if(pay) {
    const period=view==='home'?day().slice(0,7):month;
    edit('payments',{lease:pay,month:period,amount:(ledger(data,period).find(r=>r.lease.id===pay).balance/100).toFixed(2)});
  }
  if(button.id==='add') edit(target());
  if(button.id==='close') $('dialog').close();
  if(button.id==='remove') save(true);
  if(button.id==='backup') {
    try { $('#notice').textContent='Backup saved to '+(await api('backup','POST',{})).path; }
    catch(error) { $('#notice').textContent=error.message; }
  }
});
$('#page').oninput=e=>{
  if(e.target.type==='search') query=e.target.value;
  else if(e.target.value) month=e.target.value;
  list();
};
try { await api('data'); render(); }
catch(error) { $('#page').textContent='Could not load portfolio. '+error.message; }
