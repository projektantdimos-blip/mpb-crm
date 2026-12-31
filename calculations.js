(() => {
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const opt=(v,label)=>'<option value="'+esc(v)+'">'+esc(label)+'</option>';
const fmt=(n,d=2)=>n==null?'По запросу':n.toLocaleString('ru-RU',{maximumFractionDigits:d,minimumFractionDigits:d===2?2:0});
const rub=n=>fmt(n)+(n==null?'':' ₽');
const stamp=(x)=>new Date(x*1000).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'});
const day=x=>new Date(x*1000+10800000).toISOString().slice(0,10);
const norm=x=>String(x??'').trim().toLowerCase().replaceAll('ё','е');
const query=new URLSearchParams(location.search);
const embedded=window.parent!==window&&query.get('embed')==='1';
document.body.classList.toggle('inCRM',embedded);
const tabs=$('pageTabs');
const icons={
  installation:'M4 4h16v16H4z M8 8h8 M8 12h1m3 0h1m3 0h.1 M8 16h1m3 0h1m3 0h.1',
  design:'M4 20h16L4 4z M8 16h3l-3-3z M13 5l6 6m-4-8 6 6-2 2-6-6z',
  budget:'M12 2 2 8l10 6 10-6z M2 12l10 6 10-6 M2 16l10 6 10-6',
  service:'M12 3 4 6v6q0 6 8 10 8-4 8-10V6z M8 12l3 3 5-6',
  protection:'M13 2q2 5-1 8-2-2-3-3-7 8-1 13 4 3 9-1 6-6-4-17z M12 14q-4 6 0 7 4-2 0-7z',
  audit:'M5 3h14v18H5z M9 7h6 M8 13l3 3 5-6',
  lighting:'M8 16C-3 3 27-2 16 16z M9 19h6 M11 22h2',
  other:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z'
};
let state,records=[],context='',filterContext='',current=null,edit=null,dirty=false,saving=false,withExcel=false;
const historyBySeries=new Map();
let refreshId=0;
let previewId=0,timer,view='',viewId=0,editorScroll=0,savedId=0;
const refs=()=>state.refs;
const refFor=s=>refs().find(x=>x.source===s);
const fields=['customer','project','recipient','address','comment'];
const session=localStorage.getItem('mpb_session');
function error(e,target='message'){
  $(target).hidden=!e;$(target).textContent=e?.message||String(e||'');
  if(e&&target==='message')window.scrollTo(0,0);
}
async function api(path='',body=null,binary=false){
  if(!session||session!==localStorage.getItem('mpb_session'))throw Error('Сотрудник сменился. Обновите окно калькуляций.');
  const cfg=JSON.parse(localStorage.getItem('mpb_bridge')||'{}');
  const response=await fetch((cfg.url||'').replace(/\/+$/,'')+'/api/crm/calculations'+path,{
    method:body?'POST':'GET',cache:'no-store',headers:{'X-Api-Key':cfg.key||'','X-Session':session,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined});
  if(!response.ok){
    const d=(await response.json().catch(()=>({}))).detail;
    throw Error(typeof d==='string'?d:'Не удалось выполнить операцию. Проверьте заполнение полей.');
  }
  if(binary)return response;
  return response.json();
}
function show(next,resume=false){
  if(view==='editor'&&next!=='editor')editorScroll=window.scrollY;
  for(const s of ['journal','editor','detail'])$(s).hidden=next!==s;
  // Запрос предварительного итога продолжает работать, пока открыт реестр.
  view=next;viewId++;error();
  const registry=next!=='editor';
  $('pageTools').hidden=false;
  $('switch').hidden=registry||!!edit?.parent;
  tabs.classList.toggle('registryActive',registry);
  $('journalTab').setAttribute('aria-controls',next==='detail'?'detail':'journal');
  for(const tab of tabs.children){
    const active=tab.id===(registry?'journalTab':'editorTab');
    tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
  }
  document.title=(registry?'Реестр калькуляций':'Рассчет стоимости')+' · МПБ';
  if(embedded)window.parent.mpbCalcTab?.(registry);
  window.scrollTo(0,resume?editorScroll:0);
}
function pickerCards(){
  const titles={installation:'Монтаж СПС.СОУЭ',budget:'Бюджетный вариант СПС.СОУЭ'};
  const hints={installation:'Работы и ПНР',design:'Системы и экспертиза',budget:'Оборудование и монтаж',service:'В месяц и за год',protection:'Три варианта',audit:'По площади',lighting:'Светильники и монтаж',other:'ТО, испытания и выезд'};
  const services=[],materials=[];
  for(const [k,t] of Object.entries(state.calcs)){
    if(k==='equipment'||k==='repair')continue;
    const isMaterial=k!=='lighting'&&Object.hasOwn(state.calcs.equipment.sources,k);
    (isMaterial?materials:services).push([k,t]);
  }
  const group=(title,arr)=>'<div class="group">'+title+'</div><div class="cards">'+arr.map(([k,t])=>
    '<button data-kind="'+k+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(icons[k]||icons.budget)+'"/></svg><span>'+
    esc(titles[k]||t.title)+'<small>'+esc(hints[k]||('Позиций в прайсе — '+Object.keys(t.items).length))+'</small></span><b>›</b></button>').join('')+'</div>';
  return group('Работы и услуги',services)+group('Оборудование и материалы с расчётом монтажа',materials);
}
function totalText(x){
  if(x.totals.length===3)return '<b>3 варианта</b>'+x.totals.map(([k,v])=>'<small>'+esc(k)+' '+rub(v)+'</small>').join('');
  return '<b>'+rub(x.totals[0][1])+'</b>'+(x.totals.length===2?'<small>в месяц</small>':'');
}
function reset(){
  for(const k of ['find','by','type','from','to'])$(k).value='';
  renderList();
}
// Сначала выбираем последнюю версию каждого расчёта. Фильтры не должны возвращать старые версии.
function indexRecords(entries){
  historyBySeries.clear();
  for(const entry of entries){
    if(!historyBySeries.has(entry.series))historyBySeries.set(entry.series,[]);
    historyBySeries.get(entry.series).push(entry);
  }
  records=[];
  for(const versions of historyBySeries.values()){
    versions.sort((a,b)=>b.version-a.version);
    records.push(versions[0]);
  }
  records.sort((a,b)=>b.id-a.id);
}
function renderList(){
  const search=norm($('find').value),type=$('type').value,by=$('by').value;
  const from=$('from').value,to=$('to').value;
  const source=refFor(filterContext);
  $('context').hidden=!source;
  $('context').innerHTML=source?'<b>'+esc(source.label)+'</b>　'+esc(source.customer)+'　'+esc(source.project)+' <button id="all">Все расчёты</button>':'';
  const list=records.filter(x=>(!filterContext||filterContext===x.source)&&(!type||x.kind===type||x.books?.includes(type))&&(!by||x.author===by)&&
      (!from||day(x.created)>=from)&&(!to||day(x.created)<=to)&&
      norm([x.customer,x.recipient,x.address,x.project,x.label,x.author,x.manager,x.title,bookNames(x),'№'+x.series].join(' ')).includes(search));
  $('subtitle').textContent=records.length?'Расчётов — '+list.length+'　·　Только последние версии　·　Время московское':'Сохранённые в CRM расчёты появятся здесь.';
  $('filters').hidden=!records.length;
  $('records').innerHTML=list.length?'<div class="panel registry"><table><thead><tr><th>Расчёт и дата</th><th>Заказчик и проект</th><th>Калькуляция и адрес</th><th>Подготовил</th><th class="num">Сумма</th><th></th></tr></thead><tbody>'+
    list.map(x=>'<tr data-id="'+x.id+'"><td><button class="inline">№'+x.series+' · Версия '+x.version+'</button><small>'+stamp(x.created)+'</small></td><td><b>'+esc(x.customer)+'</b>'+
      (x.recipient?'<small>Получатель — '+esc(x.recipient)+'</small>':'')+'<small>'+esc(x.project)+'</small></td><td><span class="pill">'+esc(x.title)+'</span><small>'+esc(bookNames(x))+'</small><small>'+esc(x.address)+'</small></td><td>'+
      esc(x.author)+'<small>'+esc(x.label)+'</small></td><td class="num">'+totalText(x)+'</td><td><button class="excel" data-excel="'+x.id+'">Excel</button></td></tr>').join('')+'</tbody></table></div>':
    '<div class="panel empty">'+(records.length?'По этим условиям пока нет расчётов.':'Пока нет сохранённых калькуляций.')+'</div>';
}
async function refresh(){
  const seq=++refreshId;
  const entries=await api();
  if(seq!==refreshId)return;
  const shown=view==='detail'?historyBySeries.get(current.series)?.[0]?.id:null;
  indexRecords(entries);
  const old=$('by').value;
  $('by').innerHTML=opt('','Все сотрудники')+[...new Set(records.map(x=>x.author))].sort().map(x=>opt(x,x)).join('');
  $('by').value=records.some(x=>x.author===old)?old:'';
  if(view==='journal')renderList();
  else if(view==='detail'&&shown!==historyBySeries.get(current.series)?.[0]?.id)details(current);
}
function openRegistry(){
  show('journal');renderList();
  refresh().catch(e=>{if(view==='journal')error(e)});
}
function openEditor(){
  if(view==='editor')return;
  if(edit)show('editor',true);
  else start('equipment');
}
function allowReplace(){
  return !saving&&(!dirty||confirm('Заменить несохранённый расчёт? Введённые данные будут потеряны.'));
}
function chooseTab(registry){
  if(registry)openRegistry();else openEditor();
  $(registry?'journalTab':'editorTab').focus({preventScroll:true});
}
tabs.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();chooseTab(e.key==='ArrowRight'||e.key==='End');
});
let drag=null;
tabs.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  e.target.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,from:view==='editor'?0:1};
});
tabs.addEventListener('pointermove',e=>{
  if(e.pointerId!==drag?.id)return;
  const dx=e.clientX-drag.x;
  if(!drag.moved&&Math.abs(dx)<6)return;
  if(!drag.moved){tabs.setPointerCapture(e.pointerId);drag.moved=true;tabs.classList.add('dragging')}
  drag.position=Math.min(1,Math.max(0,drag.from+2*dx/(tabs.clientWidth-8)));
  tabs.style.setProperty('--offset',drag.position*100+'%');
});
function endDrag(e){
  // При переносе захвата с кнопки на всю полоску браузер посылает событие кнопке.
  if(e.type==='lostpointercapture'&&e.target!==tabs)return;
  if(e.pointerId!==drag?.id)return;
  const d=drag;drag=null;
  tabs.classList.remove('dragging');tabs.style.removeProperty('--offset');
  if(d.moved&&e.type==='pointerup'&&Math.round(d.position)!==d.from)chooseTab(d.position>=.5);
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])tabs.addEventListener(name,endDrag);
$('editorTab').onclick=()=>chooseTab(false);
$('journalTab').onclick=()=>chooseTab(true);
function assign(source,request){
  $('ref').value=source||'';
  const d=request||refFor(source)||{};
  for(const key of fields)$(key).value=d[key]||'';
}
function input(key,val,label,extra=''){
  return '<input data-key="'+key+'" value="'+esc(val)+'" aria-label="'+esc(label)+'" '+extra+'>';
}
let kitTab='bolid';
function bookNames(record){
  return (record.books||[]).map(k=>state.calcs.equipment.sources[k]).filter(Boolean).join(', ');
}
function kitValues(origin,request){
  if(!request||origin==='equipment')return {mount:'on',...request?.values};
  // В старых калькуляциях хранилась только поставка. Копии открываются с текущими ставками.
  const v={mount:'off'};
  if(origin==='lighting'){
    v.qlighting_1=request.values.qty||'';
    v.plighting_1=request.values.price||'';
  }else{
    for(const [key,x] of Object.entries(request.values)){
      if(!/^[qp]\d+$/.test(key)||key==='p9'&&origin==='bolid')continue;
      v[key[0]+origin+'_'+key.slice(1)]=x;
    }
  }
  return v;
}
const isFilled=k=>Number(String(edit.values['q'+k]||0).replace(',','.'))>0;
const jobTitle=(j,w)=>w.name+(['12','13'].includes(j)?' '+w.desc:'');
function setupKit(on,origin,v){
  $('kit').hidden=!on;$('labor').hidden=true;
  $('labor').replaceChildren();$('kitTabs').replaceChildren();
  if(!on)return;
  const cfg=state.calcs.equipment;
  const first=Object.keys(cfg.items).find(k=>isFilled(k));
  kitTab=origin!=='equipment'?origin:(first?cfg.items[first].source:'bolid');
  $('includeWork').checked=v.mount!=='off';
  $('showRates').checked=false;
  $('kitTabs').innerHTML=[...Object.entries(cfg.sources),['picked','Выбрано'],['works','Монтаж']].map(([key,title])=>
    '<button data-book="'+key+'" type="button">'+esc(title)+'<b></b></button>').join('');
  $('labor').innerHTML='<div class="laborIntro"><h3>Монтаж по выбранным позициям</h3>'+
    '<p>Количество оборудования уже учтено. В графе «Добавить» укажите только дополнительные работы, например кабельные проходки.</p>'+
    '<button type="button" class="inline" data-book="picked">Изменить привязку к работам</button></div>'+
    '<div class="laborLine itemHead"><span>Вид работы</span><span>Из позиций</span><span>Добавить</span><span>Всего</span><span>Сумма, ₽</span></div>'+
    Object.entries(state.calcs.installation.items).map(([j,w])=>'<div class="laborLine" data-work="'+j+'"><div><b>'+esc(jobTitle(j,w))+'</b><small>'+rub(w.price)+' / '+esc(w.unit)+'</small></div>'+
      '<div><small>Из позиций</small><span data-auto>—</span></div><div><small>Добавить</small>'+
      input('e'+j,v['e'+j]??'','Добавить — '+jobTitle(j,w),'inputmode="decimal" placeholder="0"')+'</div>'+
      '<div><small>Всего</small><span data-qty>—</span></div><div><small>Сумма, ₽</small><b data-cost>—</b></div></div>').join('');
}
function kitButtons(){
  const cfg=state.calcs.equipment;
  const counts={picked:0};
  for(const [k,item] of Object.entries(cfg.items))if(isFilled(k)){
    counts.picked++;counts[item.source]=(counts[item.source]||0)+1;
  }
  const tab=$('filled').checked?'picked':$('search').value?'':kitTab;
  for(const btn of $('kitTabs').children){
    const key=btn.dataset.book;
    btn.setAttribute('aria-pressed',String(tab===key));
    btn.querySelector('b').textContent=counts[key]||'';
    btn.hidden=key==='works'&&edit.values.mount==='off';
  }
  $('positions').hidden=kitTab==='works';
  $('labor').hidden=kitTab!=='works';
  $('ratesLabel').hidden=kitTab==='works'||edit.values.mount==='off';
}
function switchBook(key){
  $('search').value='';$('filled').checked=key==='picked';
  if(key!=='picked')kitTab=key;
  else if(kitTab==='works')kitTab='bolid';
  filterItems();
  $('kit').scrollIntoView({block:'start'});
}
$('includeWork').onchange=()=>{
  edit.values.mount=$('includeWork').checked?'on':'off';dirty=true;
  if(kitTab==='works'&&edit.values.mount==='off')switchBook('picked');
  update();
};
$('showRates').onchange=filterItems;
function rateLabel(k,item){
  const j=edit.values['m'+k]??item.job;
  const w=state.calcs.installation.items[j];
  if(j==='0')return item.included||'Без отдельной работы';
  if(!w)return item.route?'Выберите способ прокладки':'Выберите вид работы';
  return jobTitle(j,w)+' — '+fmt(w.price,2)+' ₽/'+w.unit+(item.pack?' · '+fmt(item.pack*w.price,0)+' ₽/уп.':'');
}
function mountChoice(row,k,item,filled){
  const area=row.querySelector('.mountChoice');
  const hint=row.querySelector('.jobRate');
  hint.hidden=filled||edit.values.mount==='off'||!$('showRates').checked;
  if(!hint.hidden){
    const text=rateLabel(k,item);
    if(hint.textContent!==text)hint.textContent=text;
    hint.classList.toggle('alert',!(edit.values['m'+k]??item.job));
  }
  area.hidden=!filled||edit.values.mount==='off';
  if(area.hidden)return;
  const value=edit.values['m'+k]??item.job;
  const jobs=state.calcs.installation.items;
  if(!area.firstChild){
    const options=Object.entries(jobs).filter(([j,w])=>item.route?['17','18','19','20','23'].includes(j):
      item.pack?j==='22':(w.unit==='м')===(item.unit==='м'));
    area.innerHTML='<label><span>Монтаж</span><select data-key="m'+k+'">'+
      (!item.job?opt('',item.route?'Выберите способ прокладки':'Выберите вид работы'):'')+
      opt('0',item.included||'Без отдельной работы')+options.map(([j,w])=>opt(j,jobTitle(j,w)+' — '+fmt(w.price,0)+' ₽/'+w.unit)).join('')+
      '</select></label><b></b>';
  }
  const select=area.querySelector('select');
  if(select.value!==value)select.value=value;
  area.classList.toggle('missing',value==='');
  const w=jobs[value];
  const qty=Number(String(edit.values['q'+k]).replace(',','.'))*(item.pack||1);
  area.querySelector('b').textContent=w&&Number.isFinite(qty)?
    (item.pack?fmt(qty,0)+' шт. · ':'')+rub(w.price*qty):'';
}
function renderWorks(works){
  for(const row of $('labor').querySelectorAll('[data-work]')){
    const w=works[row.dataset.work];
    row.classList.toggle('active',!!w);
    row.querySelector('[data-auto]').textContent=w?fmt(w.auto,6):'—';
    row.querySelector('[data-qty]').textContent=w?fmt(w.qty,6):'—';
    row.querySelector('[data-cost]').textContent=w?fmt(w.amount):'—';
  }
}
function renderKitResult(data){
  renderWorks(data.works);
  $('breakdown').innerHTML=data.summary.map(([k,v])=>'<div class="summaryLine"><span>'+esc(k)+'</span><b>'+rub(v)+'</b></div>').join('')+
    (edit.values.mount==='on'?'<button type="button" class="inline" data-book="works">Проверить монтаж →</button>':'<p>Только поставка, без монтажа.</p>')+
    (data.issues.length?'<div class="warn"><b>Нужно уточнить ('+data.issues.length+')</b>'+
      data.issues.map(x=>'<button class="inline" type="button" data-issue="'+x.key+'">'+esc(x.message)+'</button>').join('')+'</div>':'');
  $('download').disabled=$('save').disabled=!!data.issues.length;
}
$('editor').addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.book)switchBook(b.dataset.book);
  if(b.dataset.issue){
    const k=b.dataset.issue;
    switchBook('picked');
    const row=$('items').querySelector('[data-item="'+k+'"]');
    row.scrollIntoView({block:'center'});
    (row.querySelector('.mountChoice.missing select')||row.querySelector('.rate input'))?.focus();
  }
});
function sprinklerBlock(cfg,values){
  if(!cfg)return '';
  const row=(item,auto=false)=>{
    const key=auto?'sprinklerBase':item.key;
    const field=auto?'<b id="sprinklerQty">—</b>':input('q'+key,values['q'+key]??'',
      item.qtyLabel||'Количество — '+item.name,'inputmode="numeric" placeholder="0" autocomplete="off"');
    return '<div class="item" data-item="'+esc(key)+'"><div class="name">'+esc(item.name)+
      (auto?' <span class="autoBase">Авто</span>':'')+'<small>'+esc(item.desc)+'</small></div>'+
      '<div class="rate">'+fmt(item.price,0)+'</div><div class="qty">'+field+'<small>'+esc(item.unit)+'</small></div>'+
      '<div class="lineSum" id="a'+esc(key)+'">—</div></div>';
  };
  return '<section id="sprinklerBlock" tabindex="-1" aria-labelledby="sprinklerTitle">'+
    '<div class="sprinklerHead"><div><h3 id="sprinklerTitle">'+esc(cfg.title)+'</h3>'+
    '<p>База добавится один раз за объект при заполнении любой позиции. Все ставки окончательные.</p></div>'+
    '<div id="sprinklerAmount"><strong id="sprinklerMonth">—</strong><small id="sprinklerYear"></small></div></div>'+
    '<div class="item itemHead"><span>Наименование</span><span class="rate">Ставка, ₽</span><span>Количество</span><span class="lineSum">Сумма, ₽</span></div>'+
    row(cfg.base,true)+cfg.items.map(item=>row(item)).join('')+'</section>';
}
function filterSprinkler(cfg,search,only){
  const block=$('sprinklerBlock');
  const active=cfg.items.some(x=>Number(edit.values['q'+x.key])>0);
  let visible=0;
  for(const item of [cfg.base,...cfg.items]){
    const row=block.querySelector('[data-item="'+(item.key||'sprinklerBase')+'"]');
    const filled=item.key?Number(edit.values['q'+item.key])>0:active;
    const matches=norm([cfg.title,item.name,item.desc,item.qtyLabel,item.unit].join(' ')).includes(search);
    row.classList.toggle('filled',filled);
    row.hidden=!matches||(only&&!filled);
    if(!row.hidden)visible++;
  }
  block.hidden=!visible;
  return visible;
}
function sprinklerResult(part){
  $('sprinklerQty').textContent=part?'1':'—';
  $('sprinklerMonth').textContent=(part?rub(part.month):'— ₽')+' / мес.';
  $('sprinklerYear').textContent=(part?rub(part.year):'— ₽')+' / год';
}
$('toSprinkler').onclick=()=>{
  $('search').value='';$('filled').checked=false;filterItems();
  $('sprinklerBlock').style.scrollMarginTop=$('positions').querySelector('.tools').offsetHeight+'px';
  $('sprinklerBlock').focus({preventScroll:true});
  $('sprinklerBlock').scrollIntoView({block:'start'});
};
function start(kind,base=null,version=false){
  const req=base?.request;
  const origin=kind;
  const kit=kind==='equipment'||Object.hasOwn(state.calcs.equipment.sources,kind);
  if(kit)kind='equipment';
  const cfg=state.calcs[kind];
  const v=kit?kitValues(origin,req):{...req?.values};
  const changes=[];
  $('toSprinkler').hidden=!cfg.sprinkler;
  if(cfg.sprinkler&&Number(v.q10)>0&&base?.report&&!base.report.sprinkler){
    if(base.report.lines.some(row=>row[1]==='направление'))changes.push('Сверьте количество направлений с числом узлов управления.');
    changes.push('ТО спринклерного АУП пересчитано по новым ставкам. Перенесено только количество узлов управления. Проверьте состав оборудования.');
  }
  // При копировании старого расчёта не переносим ручной выезд и снятый с прайса осмотр.
  if(kind==='other'&&req){
    if(Number(v.q9)>0)changes.push('Вместо ручного выезда применено правило для ТО.');
    if(Number(v.q11)>0)changes.push('Ежеквартальный осмотр ПК исключён из нового расчёта.');
    delete v.q9;delete v.q11;
  }
  // Для нового расчёта (включая копии и новые версии) трасса выбирается заново.
  // По остальным позициям сохраняются явные ручные настройки из запроса.
  if(kit&&req)for(const [k,item] of Object.entries(cfg.items))if(item.route)delete v['m'+k];
  const source=req?req.source:context;
  if(version&&source&&!refFor(source))throw Error('Карточка недоступна. Создайте отдельную копию.');
  edit={kind,values:v,parent:version?base.id:0,token:crypto.randomUUID()};
  show('editor');dirty=false;
  setupKit(kit,origin,v);
  $('formTitle').textContent=cfg.title+(version?'  /  №'+base.series+'  /  Версия '+(base.version+1):'');
  $('hint').textContent=[...changes,cfg.hint].join(' ');
  $('versionHelp').textContent=version?'Предыдущая версия останется в реестре.':'После сохранения расчёт появится в реестре калькуляций.';
  $('ref').innerHTML=opt('','Без привязки, заполнить вручную')+refs().map(x=>opt(x.source,[x.label,x.customer,x.project,x.address].filter(Boolean).join(' — '))).join('');
  $('ref').disabled=version;
  assign(refFor(source)?source:'',req);
  $('options').hidden=!cfg.fields.length;
  $('options').innerHTML=cfg.fields.map(([key,label,initial,choices])=>{
    const value=v[key]??initial;v[key]=String(value);
    return '<label>'+esc(label)+(choices?'<select data-key="'+key+'">'+choices.map(t=>opt(t,t)).join('')+'</select>':input(key,value,label,'inputmode="decimal" autocomplete="off"'))+'</label>';
  }).join('');
  for(const x of $('options').querySelectorAll('select'))x.value=v[x.dataset.key];
  $('search').value='';$('filled').checked=false;
  $('positions').hidden=!Object.keys(cfg.items).length;
  let group='';
  $('items').innerHTML='<div class="item itemHead"><span>Наименование</span><span class="rate">'+(kind==='service'?'База':kind==='repair'?'Ставка':kind==='budget'?'С монтажом':'Цена')+', ₽</span><span>Количество</span><span class="lineSum">Сумма, ₽</span></div>'+
    Object.entries(cfg.items).map(([k,x])=>{
      let h='';
      const caption=kit?[cfg.sources[x.source],x.group].filter(Boolean).join(' / '):x.group;
      if(group!==caption){group=caption;h='<div class="itemGroup">'+esc(group)+'</div>'}
      const q=v['q'+k]??x.default??'';
      if(q!=='')v['q'+k]=String(q);
      const desc=x.desc&&x.desc!==x.name?'<small>'+esc(x.desc)+'</small>':'';
      const batch=x.smallBatch;
      const rateNote=x.objectBase?'<small>В сумму входит база ДУ '+fmt(x.objectBase,0)+' ₽ за объект. Минимум '+fmt(x.minimum,0)+' ₽/мес.</small>':
        batch?'<small>1–'+batch.limit+' шт. по '+fmt(batch.price,0)+' ₽, от '+(batch.limit+1)+' шт. вся партия по '+fmt(x.price,0)+' ₽/шт.</small>':'';
      const editable=(x.price==null||x.editable)&&!x.cable;
      const price=editable?input('p'+k,v['p'+k]??x.price??'','Цена '+x.name,'inputmode="decimal" placeholder="Цена, ₽"'):
        (x.cable?'По кабелю':typeof x.price==='string'?'За комплект':fmt(x.price+(x.labor||0),4));
      const title=x.custom?input('n'+k,v['n'+k]??'','Своя работа','placeholder="Название работы" maxlength="250"')+
        input('u'+k,v['u'+k]??'','Единица измерения','placeholder="Ед. изм." maxlength="20"'):esc(x.name)+desc;
      return h+'<div class="item" data-item="'+k+'"><div class="name">'+title+rateNote+
        (kit?'<small class="jobRate" hidden></small>':'')+
        (x.warning?'<small class="alert">'+esc(x.warning)+'</small>':'')+
        (x.labor?'<small>Оборудование '+rub(x.price)+' + монтаж '+rub(x.labor)+'</small>':'')+(x.replace?'<small>С демонтажем</small>':'')+
        '</div><div class="rate">'+price+'</div><div class="qty">'+input('q'+k,q,x.qtyLabel||'Количество '+x.name,'inputmode="decimal" placeholder="0"')+
        '<small>'+esc(x.unit)+'</small></div><div class="lineSum" id="a'+k+'">—</div>'+(kit?'<div class="mountChoice" hidden></div>':'')+'</div>';
    }).join('')+sprinklerBlock(cfg.sprinkler,v)+'<div class="empty" id="noitems" hidden>Подходящих позиций нет.</div>';
  update();
}
function filterItems(){
  if(!edit)return;
  const kit=edit.kind==='equipment';
  const s=norm($('search').value),only=$('filled').checked;
  if(kit)kitButtons();
  let group=null,n=0;
  for(const row of $('items').children){
    if(row.classList.contains('itemGroup')){group=row;group.hidden=true;continue}
    const k=row.dataset.item;if(!k)continue;
    const qty=Number(String(edit.values['q'+k]||0).replace(',','.'));
    const filled=qty>0;
    row.classList.toggle('filled',filled);
    const item=state.calcs[edit.kind].items[k];
    if(item.smallBatch){
      const price=filled&&qty<=item.smallBatch.limit?item.smallBatch.price:item.price;
      row.querySelector('.rate').textContent=filled?fmt(price):'от '+fmt(item.price,0);
    }
    if(kit)mountChoice(row,k,item,filled);
    row.hidden=(only&&!filled)||(kit&&!only&&!s&&item.source!==kitTab)||
      !!(s&&!norm([item.name,item.desc,item.qtyLabel,group?.textContent,edit.values['n'+k],
        kit&&$('showRates').checked&&edit.values.mount!=='off'?rateLabel(k,item):''].join(' ')).includes(s));
    if(!row.hidden){n++;if(group)group.hidden=false}
  }
  const sprinkler=state.calcs[edit.kind].sprinkler;
  if(sprinkler){
    $('items').firstElementChild.hidden=n===0;
    n+=filterSprinkler(sprinkler,s,only);
  }
  $('noitems').hidden=n>0;
}
function update(){
  filterItems();
  clearTimeout(timer);
  const seq=++previewId;
  $('total').innerHTML='<small>Рассчитываем стоимость…</small>';
  $('breakdown').innerHTML='';
  for(const el of $('items').querySelectorAll('[id^=a]'))el.textContent='—';
  $('download').disabled=$('save').disabled=true;
  timer=setTimeout(async()=>{
    try{
      const data=await api('/preview',{kind:edit.kind,values:edit.values});
      if(seq!==previewId)return;
      if(data.priceDate!==state.priceDate)throw Error('Ставки изменились. Обновите страницу и проверьте итог.');
      $('total').innerHTML=data.totals.map(([k,v])=>'<div class="'+(data.totals.length>1?'many':'')+'"><small>'+esc(k)+'</small><strong>'+rub(v)+'</strong></div>').join('');
      for(const [k,v] of Object.entries(data.amounts))$('a'+k).textContent=fmt(v);
      if(edit.kind==='equipment'){renderKitResult(data);return}
      let extras=['other','service'].includes(edit.kind)||data.lines.length<=7?data.lines:data.lines.filter(r=>r[2]===null);
      if($('sprinklerBlock'))sprinklerResult(data.sprinkler);
      if(data.sprinkler){
        extras=data.lines.slice(0,data.sprinkler.start);
        extras.push([state.calcs.service.sprinkler.title,'',null,null,data.sprinkler.month]);
      }
      $('breakdown').innerHTML=extras.map(r=>'<div class="summaryLine"><span>'+esc(r[0])+'</span><b>'+rub(r[4])+'</b></div>').join('')+
        [...new Set(data.notes)].map(t=>'<div class="warn">'+esc(t)+'</div>').join('');
      $('download').disabled=$('save').disabled=false;
    }catch(e){if(seq===previewId){
      if($('sprinklerBlock'))sprinklerResult(null);
      $('total').innerHTML='<small>Для расчёта</small>'+esc(e.message);
      if(edit.kind==='equipment')renderWorks({});
    }}
  },140);
}
function promptAddress(excel){
  error();
  for(const id of ['customer','project']){
    if(!$(id).value.trim()){
      $(id).focus();$(id).setCustomValidity('Заполните это поле или выберите карточку CRM.');
      $(id).reportValidity();return;
    }
  }
  withExcel=excel;
  $('saveInfo').textContent=[$('customer').value,$('project').value].join(' — ');
  $('submit').textContent=excel?'Сохранить и скачать Excel':'Сохранить в реестр';
  error(null,'saveError');$('saveBox').showModal();$('address').focus();$('address').select();
}
async function download(id){
  const res=await api('/'+id+'/excel',null,true);
  const a=document.createElement('a');
  const name=res.headers.get('Content-Disposition')?.split("filename*=UTF-8''")[1];
  a.download=name?decodeURIComponent(name):'Калькуляция '+id+'.xlsx';
  const url=URL.createObjectURL(await res.blob());
  a.href=url;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function details(x){
  current=x;show('detail');
  const report=x.report;
  const versions=historyBySeries.get(x.series)||[x];
  const newer=versions[0].version>x.version;
  const meta=[['Заказчик',x.customer],['Получатель',x.recipient],['Проект',x.project],['Адрес объекта',x.address],['Карточка CRM',x.label],
    ['Менеджер',x.manager],['Комментарий для CRM',x.request.comment],...report.details];
  const nav='<div class="actions savedActions"><button data-back class="inline">← В реестр</button>'+
    (x.id===savedId?'<span class="status" role="status">✓ Сохранено в реестре</span>':'')+
    '<button data-new>＋ Новый расчёт</button></div>';
  $('detail').innerHTML=nav+'<div class="heading"><div><h1>'+esc(x.title)+'  /  №'+x.series+'</h1>'+
    '<p>'+(newer?'Архивная версия ':'Версия ')+x.version+' от '+stamp(x.created)+' МСК　·　'+esc(x.author)+'　·　Прайс от '+esc(report.priceDate)+'</p></div><div class="actions">'+
    '<button id="copy">Создать копию</button>'+(newer?'':'<button id="revise">Редактировать расчет</button>')+
    '<button class="primary" data-excel="'+x.id+'">Скачать Excel</button></div></div>'+
    (versions.length>1?'<section class="history"><h3>История версий</h3><div class="versions">'+versions.map((t,i)=>
      '<button data-id="'+t.id+'" aria-current="'+(x.id===t.id)+'"><span>Версия '+t.version+
      (i===0?' · Последняя':'')+'</span><small>'+stamp(t.created)+' · '+esc(t.author)+'</small>'+
      (t.totals.length===3?'<strong>3 варианта</strong>':'<strong>'+rub(t.totals[0][1])+(t.totals.length===2?' в месяц':'')+'</strong>')+
      '</button>').join('')+'</div></section>':'')+
    '<div class="panel meta">'+meta.filter(t=>t[1]!==''&&t[1]!=null).map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(typeof v==='number'?fmt(v,4):v)+'</strong></div>').join('')+'</div>'+
    '<div class="panel report"><table><thead><tr><th>Наименование</th><th>Ед. изм.</th><th class="num">Количество</th><th class="num">Цена, ₽</th><th class="num">Сумма, ₽</th></tr></thead><tbody>'+
    report.lines.map(([name,unit,q,rate,v],i)=>(report.sections?.[i]?'<tr class="category"><td colspan="5">'+esc(report.sections[i])+'</td></tr>':'')+'<tr><td>'+esc(name)+'</td><td>'+esc(unit)+'</td><td class="num">'+(q==null?'':fmt(q,6))+'</td><td class="num">'+
      (rate==null?'':fmt(rate,6))+'</td><td class="num"><b>'+fmt(v)+'</b></td></tr>').join('')+
    report.totals.map(([title,v])=>'<tr class="foot"><td colspan="4">'+esc(title)+'</td><td class="num">'+rub(v)+'</td></tr>').join('')+
    '</tbody></table></div>'+[...new Set(report.notes)].map(t=>'<p class="reportNote">'+esc(t)+'</p>').join('');
  const active=$('detail').querySelector('.versions [aria-current=true]');
  if(active){
    const box=active.parentElement;
    box.scrollTop=Math.max(0,active.getBoundingClientRect().bottom-box.getBoundingClientRect().bottom+3);
  }
}
$('confirm').onsubmit=async e=>{
  e.preventDefault();
  if(saving||!edit)return;
  const d=Object.fromEntries(fields.map(k=>[k,$(k).value.trim()]));
  if(!d.address){error('Укажите адрес объекта.','saveError');return}
  saving=true;$('submit').disabled=true;error(null,'saveError');
  try{
    const x=await api('',{...edit,...d,source:$('ref').value,actor:state.actor,priceDate:state.priceDate});
    dirty=false;$('saveBox').close();savedId=x.id;
    edit=null;clearTimeout(timer);previewId++;
    if(filterContext&&filterContext!==x.source)filterContext=x.source;
    for(const k of ['find','by','type','from','to'])$(k).value='';
    refreshId++;
    const previous=historyBySeries.get(x.series)||[];
    historyBySeries.set(x.series,[x,...previous.filter(r=>r.id!==x.id)]);
    records=[x,...records.filter(r=>r.series!==x.series)];details(x);
    if(withExcel)await download(x.id);
    refresh().catch(()=>{});
  }catch(e){if($('saveBox').open)error(e,'saveError');else error('Расчёт сохранён. Не получилось скачать Excel. Повторите скачивание из карточки.')}
  finally{saving=false;$('submit').disabled=false}
};
$('saveBox').oncancel=e=>{if(saving)e.preventDefault()};
$('editor').oninput=e=>{
  const key=e.target.dataset.key;
  if(key){
    edit.values[key]=e.target.value;
    if(edit.kind==='equipment'&&key[0]==='q'){
      const k=key.slice(1);
      if(!e.target.value)delete edit.values[key];
      if(!isFilled(k)&&state.calcs.equipment.items[k]?.route)delete edit.values['m'+k];
    }
    dirty=true;update()
  }
  else if(fields.includes(e.target.id)){e.target.setCustomValidity('');dirty=true}
};
$('ref').onchange=()=>{
  const ref=$('ref').value;
  if(ref)assign(ref);
  dirty=true;
};
$('address').oninput=$('comment').oninput=()=>{dirty=true};
$('toTotal').onclick=()=>{
  $('total').focus({preventScroll:true});
  $('total').scrollIntoView({block:'start'});
};
$('filled').onchange=$('search').oninput=()=>{
  filterItems();
  // При поиске из середины каталога показываем первое совпадение под строкой поиска.
  const top=$('positions').getBoundingClientRect().top;
  if(top<0)window.scrollBy(0,top);
};
$('clear').onclick=()=>{
  if(!confirm('Очистить количества в текущей форме? Сохранённые расчёты останутся в реестре.'))return;
  if(edit.kind==='equipment'){
    for(const key of Object.keys(edit.values))if(key!=='mount')delete edit.values[key];
    for(const el of document.querySelectorAll('#items input,#labor input'))el.value='';
    for(const el of $('items').querySelectorAll('.mountChoice'))el.replaceChildren();
    $('filled').checked=false;$('search').value='';dirty=true;update();return;
  }
  for(const el of $('items').querySelectorAll('[data-key^=q]')){el.value='';edit.values[el.dataset.key]='0'}
  $('filled').checked=false;$('search').value='';dirty=true;update();
};
$('download').onclick=()=>promptAddress(true);
$('save').onclick=()=>promptAddress(false);
$('switch').onclick=()=>$('picker').showModal();
$('create').onclick=()=>$('picker').showModal();
$('home').onclick=()=>{if(state)openEditor()};
$('reset').onclick=reset;
$('refresh').onclick=()=>openRegistry();
for(const k of ['find','by','type','from','to'])$(k).oninput=renderList;
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  try{
    if(b?.hasAttribute('data-close')){if(!saving)b.closest('dialog').close();return}
    if(b?.hasAttribute('data-new'))return $('picker').showModal();
    if(b?.hasAttribute('data-back'))return openRegistry();
    if(b?.dataset.kind){
      if(!allowReplace())return;
      $('picker').close();start(b.dataset.kind);return;
    }
    if(b?.id==='all'){filterContext='';reset();return}
    if(b?.id==='copy'||b?.id==='revise'){
      if(allowReplace())start(current.kind,current,b.id==='revise');
      return;
    }
    if(b?.dataset.excel){b.disabled=true;try{await download(b.dataset.excel)}finally{b.disabled=false}return}
    const id=e.target.closest('[data-id]')?.dataset.id;
    if(id){const last=++viewId;const x=await api('/'+id);if(viewId===last)details(x)}
  }catch(ex){error(ex)}
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
window.addEventListener('storage',e=>{
  if(e.key==='mpb_session'&&e.newValue!==session){
    if(dirty)error('Сотрудник сменился. Для сохранения вернитесь к предыдущей учётной записи или обновите окно.');
    else location.reload();
  }
});
async function boot(){
  error();
  const next=await api('/init');
  state=next;
  $('price').textContent='Прайс от '+state.priceDate;
  $('user').textContent=state.name;
  $('choices').innerHTML=pickerCards();
  $('type').innerHTML=opt('','Все виды расчёта')+Object.entries(state.calcs).map(([k,v])=>opt(k,v.title)).join('');
  if(query.get('ref')){
    context=refs().find(x=>x.source.startsWith(query.get('ref')+':'))?.source||'';
    filterContext=context;
  }
  window.mpbEditor={
    dirty:()=>dirty,
    busy:()=>saving||$('saveBox').open,
    registry:()=>view!=='editor',
    select:registry=>{if(!$('picker').open&&!$('saveBox').open)chooseTab(registry)}
  };
  const action=query.get('action'),id=query.get('id');
  if(!embedded||query.get('tab')==='registry')show('journal');
  else openEditor();
  if(action==='new')$('picker').showModal();
  if(['copy','revise'].includes(action)&&/^\d+$/.test(id)){
    const requestId=++viewId;
    const x=await api('/'+id);
    if(requestId===viewId&&!dirty)start(x.kind,x,action==='revise');
  }
  if(query.get('ref')&&!context)error('Связанная карточка недоступна. Выберите проект вручную.');
  await refresh();
}
boot().catch(e=>{
  error(e);
  if(!state)$('message').insertAdjacentHTML('beforeend',' <a target="_top" href="./">Открыть CRM и войти</a>');
});
})();

