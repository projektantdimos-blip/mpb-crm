window.DealBoard=(()=>{
 const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const money=v=>Number(v||0).toLocaleString('ru-RU')+' ₽',today=()=>new Date().toLocaleDateString('sv-SE');
 const titles=['КП отправлено','Обсуждение','Подготовка договора'],statuses=['КП отправлено','Переговоры','Согласование условий'];
 let source='',manager='',filter='',paymentFilter='',search='';
 function draw(host,items,open,save,archive=false){
   let leads=items.map(x=>x.l), options=key=>[...new Set(leads.map(l=>l[key]).filter(Boolean))].sort().map(x=>'<option>'+e(x)+'</option>').join('');
   host.innerHTML='<div class="toolbar"><input type="search" placeholder="Клиент, объект или № КП"><select aria-label="Источник"><option value="">Все источники</option>'+options("funnel")+'</select><select aria-label="Менеджер"><option value="">Все менеджеры</option>'+options("owner")+'</select></div><div class="dd-row dd-tabs"></div><div class="dd-board"></div>';
   let q=host.querySelector('input'),[src,mgr]=host.querySelectorAll('select');
   q.value=search;src.value=source;mgr.value=manager;
   function paint(){
     search=q.value;source=src.value;manager=mgr.value;
     let arr=leads.filter(l=>(!source||l.funnel===source)&&(!manager||l.owner===manager)&&[l.customer,l.object,l.essence,l.contact,l.phoneEmail].join(' ').toLowerCase().includes(search.toLowerCase()));
     let due=l=>!l.nextActionDate?'':l.nextActionDate<today()?'late':l.nextActionDate===today()?'today':'';
     const tabs=archive?[["part","Частично оплачено"],["full","Оплачено"],["post","Постоплата"]]:[["today","На сегодня"],["late","Просрочено"]];
     const fits=(l,key)=>key==="post"?l.postpay:key==="part"?l.status==="Частично оплачено":key==="full"?l.status==="Оплачено":due(l)===key;
     const current=archive?paymentFilter:filter;
     host.querySelector('.dd-tabs').innerHTML=tabs.map(([key,title])=>'<button class="tab '+(current===key?'active':'')+'" aria-pressed="'+(current===key)+'" data-filter="'+key+'">'+title+' · '+arr.filter(l=>fits(l,key)).length+'</button>').join('');
     host.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{
       const next=current===b.dataset.filter?'':b.dataset.filter;
       if(archive)paymentFilter=next;else filter=next;
       paint();
     });
     if(current)arr=arr.filter(l=>fits(l,current));
     let groups=[[],[],[],[]];
     arr.sort((a,b)=>(a.nextActionDate||'z').localeCompare(b.nextActionDate||'z')).forEach(l=>{let i=statuses.indexOf(l.status);groups[i<0?3:i].push(l)});
     function card(l){
       let d=due(l),date=l.nextActionDate?l.nextActionDate.split('-').reverse().join('.'):'Без даты';
       const pay=l.status==="Частично оплачено"?"partial":l.status==="Оплачено"?"paid":"";
       const state=pay?`<span class="dd-payment" data-pay="${pay}">${e(l.status)}</span>`:"";
       const terms=l.postpay?'<span class="dd-payment" data-pay="term">Постоплата</span>':"";
       const missing=l.paymentMissingAmount?'<span class="dd-payment" data-pay="partial">Есть оплата · уточните сумму</span>':"";
       const basis=l.paymentBasis?`<small>Сумма задачи ${money(l.paymentBasis)}</small>`:"";
       const badges=state+terms+missing+basis;
       return `<button class="task-card dd-deal" draggable="true" data-lead="${+l.row}"><div class="dd-row"><b>${e(l.customer)}</b><small>№ ${l.row-1}</small></div><p>${e(l.object||l.essence)}</p><div class="dd-row"><strong>${money(l.amount)}</strong><span class="worktype">${e(l.funnel)}</span></div>${badges?`<div class="dd-terms">${badges}</div>`:""}<hr>${archive?`<div class="dd-row"><span>${pay?"":e(l.status)}</span><small>${e(l.owner)}</small></div>`:`<div class="dd-row"><span class="badge ${!l.nextAction||!l.nextActionDate||d==='late'?'c-bad':d?'c-warn':'c-blue'}">${!l.nextAction||!l.nextActionDate?'Назначить шаг и срок':d==='today'?'Сегодня':date}</span><small>${e(l.owner)}</small></div><p>${e(l.nextAction||'Назначить действие')}</p>`}</button>`
     }
     let board=host.querySelector('.dd-board');
     board.classList.toggle("dd-archive",archive);
     board.innerHTML=archive?(arr.map(card).join("")||"<p>Нет заявок в архиве</p>"):(groups[3].length?'<details class="dd-incoming" open><summary>Новые обращения · '+groups[3].length+'</summary>'+groups[3].map(card).join('')+'</details>':'')+titles.map((t,i)=>'<section class="board-col" style="--tc:var(--'+['brand-2','t-proekt','ok'][i]+')" data-column="'+i+'"><h3>'+t+' · '+groups[i].length+'</h3><small>'+money(groups[i].reduce((a,l)=>a+Number(l.amount||0),0))+'</small>'+groups[i].map(card).join('')+'</section>').join('');
     board.querySelectorAll('[data-lead]').forEach(b=>{b.onclick=()=>open(+b.dataset.lead);b.ondragstart=ev=>ev.dataTransfer.setData('application/x-mpb',b.dataset.lead)});
     board.querySelectorAll('[data-column]').forEach(col=>{
       col.ondragover=ev=>ev.preventDefault();
       col.ondrop=async ev=>{ev.preventDefault();let l=arr.find(x=>x.row===+ev.dataTransfer.getData('application/x-mpb')),status=statuses[+col.dataset.column];if(!l||l.status===status)return;
         if(l.status==='Новое обращение'||!l.nextAction||!l.nextActionDate)return open(l.row);
         try{const patch={status};if(status===statuses[2])patch.nextAction='Подготовить договор';await save(l.row,patch);Object.assign(l,patch);paint()}catch(err){alert(String(err))}
       }
     })
   }
   q.oninput=src.onchange=mgr.onchange=paint;paint()
 }
 function quick(panel,l){
   const el=document.createElement('div');el.className='dd-row';
   panel.querySelector('#k_nextAction').closest('.row2').before(el);
   const actions=['Не ответил','Думают','Пересчёт','Подготовить договор','Отказ'];
   const tasks=['Повторить звонок','Уточнить решение','Подготовить новый расчёт','Подготовить договор',''];
   el.innerHTML=actions.map(a=>'<button type="button" class="tab">'+a+'</button>').join('')+'<select id="k_reason" hidden><option value="">Причина отказа</option>'+['Цена','Сроки','Выбрали конкурента','Нет бюджета','Отмена работ','Нет связи','Другое'].map(x=>'<option>'+x+'</option>').join('')+'</select>';
   let reason=el.querySelector('select'),field=k=>panel.querySelector('#k_'+k),last='';
   function result(value){
     const comment=field('comment'),prev=comment.value;
     const base=last&&prev.endsWith(last)?prev.slice(0,-last.length).trimEnd():prev;
     last=value;
     comment.value=[base,last].filter(Boolean).join('\n');
   }
   reason.onchange=()=>result(reason.value?'Отказ · '+reason.value:'');
   field('status').addEventListener('change',()=>{
     reason.hidden=field('status').value!=='Отказ';
     if(reason.hidden&&reason.value){reason.value='';result('')}
   });
   el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
     el.querySelectorAll('button').forEach(btn=>btn.classList.toggle('active',btn===b));
     reason.hidden=i!==4;
     field('status').value=i===4?'Отказ':i===3?statuses[2]:i>=1?statuses[1]:l.status;
     field('nextAction').value=tasks[i];
     let d=new Date();d.setDate(d.getDate()+(i===1?3:1));field('nextActionDate').value=i===4?'':d.toLocaleDateString('sv-SE');
     field('lastContact').value=i===0?l.lastContact||'':today();
     reason.value='';
     field('status').dispatchEvent(new Event('change'));
     result(i===4?'':actions[i]);
     if(i===4)reason.focus();
   });
 }
 return {draw,quick}
})();