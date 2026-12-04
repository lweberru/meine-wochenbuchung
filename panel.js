(async () => {
  // Run only in the frame containing the actual time entry application.
  const visible=e=>!!(e && e.getClientRects().length && getComputedStyle(e).visibility!=='hidden');
  const text=e=>(e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();
  const find=(selector,name)=>[...document.querySelectorAll(selector)].filter(visible).filter(e=>text(e)===name || e.getAttribute('aria-label')===name);
  if (!find('[role="tab"]','Ausführliche Erfassung').length) return false;
  const previous=document.getElementById('wochenbuchung-host');
  if(previous){if(previous.dataset.version===chrome.runtime.getManifest().version)return true;previous.remove();}
  const host=document.createElement('div'); host.id='wochenbuchung-host';host.dataset.version=chrome.runtime.getManifest().version;document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
  :host{all:initial;position:fixed;inset:20px 20px 20px auto;width:min(620px,95vw);z-index:2147483647;font:14px system-ui;color:#17243a}*{box-sizing:border-box}section{background:#fff;border:1px solid #d9dfeb;border-radius:18px;box-shadow:0 16px 90px #12234455;padding:24px;height:100%;overflow:auto}header{display:flex;justify-content:space-between;align-items:center}h1{font-size:23px;margin:0}p{color:#576278;line-height:1.5}button,input{font:inherit;border:1px solid #ccd4e1;border-radius:7px;padding:8px;background:#fff;color:inherit}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}.primary{background:#2448b8;color:white;border:0}nav,footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:18px 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px 3px;border-bottom:1px solid #e7ebf2}th{font-size:12px;color:#627087}input[type=time]{width:96px;padding:6px 2px}input[type=checkbox]{accent-color:#2448b8}#status{white-space:pre-wrap;padding:12px;background:#f1f5fc;border-radius:8px;line-height:1.6}small{display:block;color:#627087;margin-top:14px}</style>
  <section><header><h1>Deine Wochenbuchung</h1><button id="close" aria-label="Schließen">×</button></header><p><a href="https://hrportalsgesprod.launchpad.cfapps.eu20.hana.ondemand.com/site/hcm#Shell-home" target="_top">Portal-Startseite öffnen</a></p><p>Woche auswählen, tatsächliche Zeiten prüfen und fehlende Ereignisse buchen.</p><nav><input type="date" id="week"><button id="last">Letzte Woche</button><button id="current">Diese Woche</button><button id="template">Vorlage speichern</button></nav><nav><label>Varianz ± <input id="variance" type="number" min="0" max="30" step="1" value="0" style="width:70px"> Minuten</label><label>Stunden Mo–Do <input id="hoursWeek" type="number" min="0.25" max="24" step="0.25" value="8.5" style="width:80px"></label><label>Stunden Fr <input id="hoursFriday" type="number" min="0.25" max="24" step="0.25" value="6" style="width:80px"></label><button id="hoursApply">Stunden übernehmen</button><button id="vary">Zeitvorschläge erstellen</button></nav><small>Vorschläge für die Wochenplanung: Alle vier Zeiten eines Tages werden gemeinsam verschoben. Tagesdauer und Wochensumme bleiben gleich. Vor dem Buchen mit den tatsächlichen Zeiten abgleichen.</small><table><thead><tr><th>Tag</th><th>Kommen</th><th>Pause ab</th><th>Pause bis</th><th>Gehen</th></tr></thead><tbody id="days"></tbody></table><nav><label><input type="checkbox" id="exceptions"> Ausnahmen erlauben</label><input id="reason" placeholder="Grundlage der Ausnahme (Pflicht)" maxlength="300"></nav><small>Standardprüfung nach ArbZG §§ 3–5. Ausgleich über 24 Wochen/6 Monate, andere Arbeitgeber, Feiertage und angrenzende Wochen werden hier nicht vollständig geprüft. Eine aktivierte Ausnahme ist keine rechtliche Freigabe.</small><footer><button id="check">Vorschau prüfen</button><button id="book" class="primary" disabled>Fehlende Zeiten buchen</button><button id="stop" disabled>Stoppen</button></footer><div id="status" role="status" aria-live="polite">Bereit. Nicht zu buchende Tage abwählen.</div><small>Die Vorlage ersetzt keine Erfassung der tatsächlichen Zeiten. Login erfolgt im Portal. Bei unklaren oder abweichenden Einträgen stoppt die Buchung.</small></section>`;
  const $=s=>root.querySelector(s);let busy=false,stop=false,approved=null;
  const status=m=>$('#status').textContent=m;
  const defaults=Array.from({length:5},(_,i)=>['08:00','12:00',i===4?'12:30':'12:45',i===4?'14:30':'17:15']);
  const saved=(await chrome.storage.local.get('template')).template;
  let template=Array.isArray(saved)&&saved.length===5?saved:defaults;
  const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  function render(){const d=new Date($('#week').value+'T12:00:00');if(isNaN(d))return;d.setDate(d.getDate()-((d.getDay()+6)%7));$('#week').value=iso(d);$('#days').replaceChildren();for(let i=0;i<5;i++){const date=new Date(d);date.setDate(d.getDate()+i);const tr=document.createElement('tr');tr.dataset.date=iso(date);const td=document.createElement('td');const check=document.createElement('input');check.type='checkbox';check.checked=true;td.append(check,document.createTextNode(' '+date.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'})));tr.append(td);for(const v of template[i]){const td=document.createElement('td'),input=document.createElement('input');input.type='time';input.value=v;td.append(input);tr.append(td)}$('#days').append(tr)}invalidate();}
  function invalidate(){approved=null;$('#book').disabled=true;}
  function ruleIssues(rows){
    const issues=[];let previous=null;
    for(const r of rows){
      const n=r.times.map(t=>Number(t.slice(0,2))*60+Number(t.slice(3)));
      const pause=n[2]-n[1],work=n[3]-n[0]-pause;
      const prefix=german(r.date)+': ';
      if(pause<15)issues.push(prefix+'Pausenabschnitt unter 15 Minuten.');
      if(pause<(work>540?45:work>360?30:0))issues.push(prefix+'Mindestpause nicht erreicht.');
      if(n[1]-n[0]>360||n[3]-n[2]>360)issues.push(prefix+'Mehr als 6 Stunden ohne Pause.');
      if(work>600)issues.push(prefix+'Mehr als 10 Stunden Arbeitszeit.');
      const start=new Date(r.date+'T'+r.times[0]+':00').getTime();
      if(previous!==null&&(start-previous)/60000<660)issues.push(prefix+'Weniger als 11 Stunden Ruhezeit.');
      previous=new Date(r.date+'T'+r.times[3]+':00').getTime();
    }return issues;
  }
  function exceptionState(){return {enabled:$('#exceptions').checked,reason:$('#reason').value.trim()};}
  function signature(rows){return JSON.stringify({rows,exception:exceptionState()});}
  function assertPastEvent(event,now=new Date()){
    const parts=Object.fromEntries(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
    const current=`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
    const time=event.time.length===5?event.time+':00':event.time;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(event.date)||!/^\d{2}:\d{2}:\d{2}$/.test(time)||event.date+'T'+time>current)throw Error('Zukunftsbuchung gesperrt: '+event.date+' '+event.type+' '+time+'. Erst nach diesem Zeitpunkt buchen (Europe/Berlin).');
  }
  function plan(){
    const rows=[...$('#days').children].filter(r=>r.querySelector('input').checked).map(r=>({date:r.dataset.date,times:[...r.querySelectorAll('[type=time]')].map(e=>e.value)}));
    if(!rows.length)throw Error('Bitte mindestens einen Tag auswählen.');
    for(const r of rows){
      if(r.times.some(t=>!/^\d{2}:\d{2}$/.test(t)))throw Error('Uhrzeiten fehlen.');
      const n=r.times.map(t=>Number(t.slice(0,2))*60+Number(t.slice(3)));
      if(n.some(v=>v<0||v>=1440)||!(n[0]<n[1]&&n[1]<n[2]&&n[2]<n[3]))throw Error('Bitte Reihenfolge der Zeiten prüfen.');
      r.times.forEach((time,i)=>assertPastEvent({date:r.date,type:['Kommen','Beginn Pause','Ende Pause','Gehen'][i],time}));
    }
    const issues=ruleIssues(rows),ex=exceptionState();
    if(ex.enabled&&!ex.reason)throw Error('Bitte die Grundlage der Ausnahme angeben.');
    if(issues.length&&!ex.enabled)throw Error(issues.join('\n')+'\nBuchung gesperrt.');
    return rows;
  }
  const delay=()=>new Promise(r=>setTimeout(r,250));
  async function wait(fn,stage='Portalantwort'){const until=Date.now()+25000;while(Date.now()<until){if(stop)throw Error('Gestoppt. Bereits gespeicherte Ereignisse bleiben erhalten.');const value=fn();if(value)return value;await delay()}throw Error(stage+': Portal reagiert nicht eindeutig. Bitte im Portal prüfen.');}
  function unique(elements,label){if(elements.length!==1)throw Error('Portal-Feld nicht eindeutig: '+label);return elements[0];}
  function activate(element){
    const target=element.querySelector('.sapMITBText,.sapUiCalItemText')||element;
    target.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window,button:0}));
    target.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window,button:0}));
    target.click();
  }
  async function clickTab(name){const tab=unique(find('[role=tab]',name),name);if(tab.getAttribute('aria-selected')!=='true')activate(tab);await wait(()=>find('[role=tab]',name).some(e=>e.getAttribute('aria-selected')==='true'),'Reiter '+name);}

  const german=date=>date.split('-').reverse().join('.');
  async function inspect(date){await clickTab('Zeitereignisliste');const navigation=await chrome.runtime.sendMessage({type:'showCalendarDate',date});if(!navigation?.ok)throw Error(navigation?.error||'Kalendermonat konnte nicht geöffnet werden.');const d=new Date(date+'T12:00:00');const label=d.toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'});const cells=()=>[...document.querySelectorAll('[role=gridcell]')].filter(visible).filter(e=>!e.matches('[aria-disabled=true]')&&(e.getAttribute('aria-label')||'').startsWith(label));let cell=await wait(()=>cells().length===1&&cells()[0],'Kalendertag '+german(date));
    if(cell.getAttribute('aria-selected')==='true'){
      const alternate=[...cell.closest('[role=grid]').querySelectorAll('[role=gridcell]')].filter(visible).find(e=>e!==cell&&e.getAttribute('aria-disabled')!=='true');
      if(!alternate)throw Error('Kalender kann nicht neu geladen werden.');
      let altLast=0;const altId=alternate.id;
      await wait(()=>{if(!cells().some(e=>e.getAttribute('aria-selected')==='true'))return true;
        if(Date.now()-altLast>750){const fresh=document.getElementById(altId);if(fresh)activate(fresh);altLast=Date.now();}return false;
      },'Tageswechsel');
      for(let i=0;i<6;i++)await delay();
      cell=cells()[0];
    }
    activate(cell);let lastAttempt=Date.now();
    await wait(()=>{
      const current=cells();
      if(current.some(e=>e.getAttribute('aria-selected')==='true'))return true;
      if(current.length===1&&Date.now()-lastAttempt>750){activate(current[0]);lastAttempt=Date.now();}
      return false;
    },'Auswahl '+german(date));
    // Selection changes synchronously, while SAP loads the event list asynchronously.
    // Wait through the busy state before trusting an empty list or selecting another day.
    for(let i=0;i<6;i++)await delay();
    await wait(()=>![...document.querySelectorAll('[aria-busy=true],.sapUiLocalBusyIndicator')].some(visible),'Tagesdaten '+german(date));
    const loadStarted=Date.now();
    await wait(()=>{
      const list=[...document.querySelectorAll('table,[role=table]')].filter(visible).find(e=>text(e).includes('Ereignistyp')&&text(e).includes('Uhrzeit'));
      if(!list)return false;
      const items=[...list.querySelectorAll('tr,[role=row]')].map(text).filter(t=>/^(Kommen|Beginn Pause|Ende Pause|Gehen) /.test(t));
      return items.length?items.every(t=>t.includes(german(date))):(text(list).includes('Keine Daten')&&Date.now()-loadStarted>2000);
    },'Ereignisliste '+german(date));
    const tables=[...document.querySelectorAll('table,[role=table]')].filter(visible).filter(e=>text(e).includes('Ereignistyp')&&text(e).includes('Uhrzeit'));const table=unique(tables,'Zeitereignisse');const lines=[...table.querySelectorAll('tr,[role=row]')].map(text);const events=[];for(const line of lines){const type=['Kommen','Beginn Pause','Ende Pause','Gehen'].find(t=>line.startsWith(t));if(!type)continue;if(!line.includes(german(date)))throw Error('Tagesansicht noch nicht geladen. Bitte erneut prüfen.');const time=line.match(/\b\d{2}:\d{2}:\d{2}\b/);if(!time)throw Error('Uhrzeit nicht lesbar.');events.push({type,time:time[0]});}if(!events.length&&!text(table).includes('Keine Daten'))throw Error('Tagesansicht unklar.');return events;}
  const eventTypes=['Kommen','Beginn Pause','Ende Pause','Gehen'];
  const portalLocks=new Map();
  function selectedRows(){return [...$('#days').children].filter(r=>r.querySelector('[type=checkbox]').checked).map(r=>({date:r.dataset.date,times:[...r.querySelectorAll('[type=time]')].map(e=>e.value)}));}
  async function syncStored(rows){
    const snapshots=[];
    for(const row of rows){const existing=await inspect(row.date),locks={};
      for(let i=0;i<4;i++){const matches=existing.filter(e=>e.type===eventTypes[i]);if(matches.length>1)throw Error('Mehrere '+eventTypes[i]+' am '+german(row.date)+'. Bitte im Portal klären.');if(matches.length)locks[i]=matches[0].time;}
      snapshots.push({row,locks});
    }
    for(const {row,locks} of snapshots){portalLocks.set(row.date,locks);const tr=[...$('#days').children].find(r=>r.dataset.date===row.date);const fields=[...tr.querySelectorAll('[type=time]')];
      for(let i=0;i<4;i++){fields[i].readOnly=i in locks;fields[i].title=i in locks?'Bereits im Portal gespeichert: '+locks[i]:'';if(i in locks){row.times[i]=locks[i].slice(0,5);fields[i].value=row.times[i];}}
      delete tr.dataset.varianceBase;
    }
    invalidate();await saveDraft();
  }
  async function pending(rows){const result=[];for(const row of rows){const existing=await inspect(row.date);for(let i=0;i<4;i++){const matches=existing.filter(e=>e.type===eventTypes[i]);if(matches.length>1)throw Error('Mehrere Ereignisse am '+german(row.date));if(matches.length&&matches[0].time.slice(0,5)!==row.times[i])throw Error('Portalstand hat sich geändert. Bitte Vorschau erneut prüfen.');if(!matches.length)result.push({date:row.date,type:eventTypes[i],time:row.times[i]+':00'});}}return result;}
  function field(label){const labels=[...document.querySelectorAll('label')].filter(visible).filter(e=>text(e)===label);return unique(labels.map(l=>document.getElementById(l.htmlFor)).filter(Boolean),label);}
  function fill(e,value){const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur();e.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));}
  async function requireBackground(){
    try{const response=await chrome.runtime.sendMessage({type:'weekbookPing'});if(!response?.ok||response.version!==chrome.runtime.getManifest().version)throw Error('Versionskonflikt');}
    catch(e){throw Error('Die Erweiterung wurde aktualisiert, aber der Hintergrunddienst ist noch nicht verbunden. Unter chrome://extensions „Meine Wochenbuchung“ neu laden, danach die Portalseite neu laden und die Erweiterung erneut öffnen. Es wurde keine weitere Buchung abgesendet.');}
  }
  async function submit(event){await requireBackground();assertPastEvent(event);await clickTab('Ausführliche Erfassung');const type=field('Ereignistyp');type.focus();const arrow=document.getElementById(type.id.replace(/-inner$/,'')+'-arrow');if(!arrow)throw Error('Ereignisauswahl: Öffnen-Schaltfläche fehlt.');activate(arrow);const option=await wait(()=>find('[role=option]',event.type)[0]||[...document.querySelectorAll('[role=option]')].filter(visible).find(e=>text(e).startsWith(event.type+' ')),'Ereignistyp '+event.type);activate(option);for(let i=0;i<6;i++)await delay();
    const formResult=await chrome.runtime.sendMessage({type:'setTimeForm',date:event.date,time:event.time});
    if(!formResult?.ok)throw Error(formResult?.error||'SAP-Formular konnte nicht gesetzt werden.');
    let stable=0;
    await wait(()=>{
      const correct=field('Ereignistyp').value===event.type&&field('Datum').value===german(event.date)&&field('Uhrzeit').value===event.time;
      stable=correct?stable+1:0;return stable>=8;
    },'Formularwerte dauerhaft übernehmen');

    assertPastEvent(event);const save=await wait(()=>find('button','Sichern').length===1&&find('button','Sichern')[0],'Speicherknopf');activate(save);const dialog=await wait(()=>[...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(visible).find(e=>text(e).includes('Senden bestätigen')),'Sendebestätigung');if(!text(dialog).includes('Ereignistyp '+event.type)||!text(dialog).includes('Datum '+german(event.date))||!text(dialog).includes('Uhrzeit '+event.time)){
      const actual=text(dialog);
      const cancel=unique([...dialog.querySelectorAll('button')].filter(e=>text(e)==='Abbrechen'),'Abbrechen');activate(cancel);
      await wait(()=>!visible(dialog),'Abweichenden Dialog abbrechen');
      throw Error('Buchung sicher abgebrochen: Bestätigung weicht ab. Erwartet: '+german(event.date)+' '+event.type+' '+event.time+'. Portal: '+actual+'. Bitte Vorschau neu prüfen.');
    }assertPastEvent(event);activate(unique([...dialog.querySelectorAll('button')].filter(e=>text(e)==='OK'),'OK'));await wait(()=>!visible(dialog));for(let attempt=0;attempt<6;attempt++){const actual=await inspect(event.date);if(actual.filter(e=>e.type===event.type&&e.time===event.time).length===1)return;await delay();}throw Error('Speicherung nicht bestätigt. Bitte im Portal prüfen.');}
  async function run(fn){busy=true;stop=false;root.querySelectorAll('button,input').forEach(e=>e.disabled=true);$('#stop').disabled=false;try{await fn()}catch(e){status(e.message);approved=null}finally{busy=false;root.querySelectorAll('button,input').forEach(e=>e.disabled=false);$('#stop').disabled=true;$('#book').disabled=!approved;}}
  $('#close').onclick=()=>{if(!busy)host.remove()};$('#stop').onclick=()=>{stop=true};$('#week').onchange=render;$('#days').oninput=e=>{delete e.target.closest('tr').dataset.varianceBase;invalidate();};$('#exceptions').onchange=invalidate;$('#reason').oninput=invalidate;
  $('#last').onclick=()=>{const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7)-7);$('#week').value=iso(d);render()};
  $('#current').onclick=()=>{const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7));$('#week').value=iso(d);render();};
  function endForHours(values,hours){
    const n=values.map(t=>{if(!/^\d{2}:\d{2}$/.test(t))throw Error('Bitte gültige Zeiten eintragen.');return Number(t.slice(0,2))*60+Number(t.slice(3));});
    if(!Number.isFinite(hours)||hours<=0||hours>24||!Number.isInteger(hours*60))throw Error('Bitte Arbeitsstunden mit ganzen Minuten eingeben.');
    if(!(n[0]<n[1]&&n[1]<n[2]))throw Error('Bitte Arbeitsbeginn und Pause prüfen.');
    const end=n[0]+Math.round(hours*60)+(n[2]-n[1]);
    if(end>=1440||end<=n[2])throw Error('Die gewünschten Stunden passen nicht zur Pause oder überschreiten den Tag.');
    return String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0');
  }
  $('#hoursApply').onclick=()=>generateSuggestions(0);
  $('#template').onclick=async()=>{template=[...$('#days').children].map(r=>[...r.querySelectorAll('[type=time]')].map(e=>e.value));await chrome.storage.local.set({template});status('Wochenvorlage gespeichert.');};
  $('#check').onclick=()=>run(async()=>{status('Gespeicherte Zeiten werden übernommen …');await syncStored(selectedRows());const rows=plan();status('Vorhandene Buchungen werden geprüft …');const events=await pending(rows);approved=events.length?signature(rows):null;status(events.length?events.map(e=>`${german(e.date)}  ${e.type}  ${e.time}`).join('\n')+'\n\n'+events.length+' fehlende Ereignisse bereit.'+(ruleIssues(rows).length?'\n\nAUSNAHME: '+exceptionState().reason+'\n'+ruleIssues(rows).join('\n'):''):'Alle Zeiten sind bereits vorhanden.');});
  $('#book').onclick=()=>run(async()=>{await requireBackground();const rows=plan();if(signature(rows)!==approved)throw Error('Bitte Vorschau erneut prüfen.');approved=null;const before=JSON.stringify(rows);await syncStored(rows);if(JSON.stringify(rows)!==before)throw Error('Portalzeiten übernommen. Bitte Vorschau erneut prüfen.');const events=await pending(rows);for(let i=0;i<events.length;i++){status(`Buchung ${i+1} von ${events.length}: ${german(events[i].date)} ${events[i].type}`);await submit(events[i]);}status('Alle Sendevorgänge abgeschlossen. Abschließende Wochenkontrolle …');try{if((await pending(rows)).length)throw Error('Noch nicht alle Ereignisse vorhanden.');}catch(e){throw Error('Sendevorgänge abgeschlossen, Wochenkontrolle nicht vollständig: '+e.message+' Bitte nur Vorschau erneut prüfen.');}status('Alle Zeiten gespeichert und im Portal geprüft.');});
  function proposedTimes(values,hours,shift,locks={}){
    const base=values.slice(0,3);
    base.push(endForHours(base,hours));
    const shifted=base.map(v=>Number(v.slice(0,2))*60+Number(v.slice(3))+shift);
    for(const [index,time] of Object.entries(locks))shifted[Number(index)]=Number(time.slice(0,2))*60+Number(time.slice(3,5));
    const pause=shifted[2]-shifted[1],target=Math.round(hours*60);
    if(!(3 in locks))shifted[3]=shifted[0]+target+pause;
    else if(!(0 in locks))shifted[0]=shifted[3]-target-pause;
    else if(shifted[3]-shifted[0]-pause!==target)throw Error('Gespeicherte Zeiten passen nicht zu den gewünschten Stunden. Stundenwert oder fehlende Pause prüfen.');
    if(!(shifted[0]<shifted[1]&&shifted[1]<shifted[2]&&shifted[2]<shifted[3]))throw Error('Gespeicherte Zeiten und Vorschlag ergeben keine gültige Reihenfolge.');
    if(shifted.some(v=>v<0||v>=1440))throw Error('Die Verschiebung würde einen Tageswechsel erzeugen.');
    return shifted;
  }
  $('#hoursWeek').oninput=invalidate;$('#hoursFriday').oninput=invalidate;
  async function generateSuggestions(forcedLimit){return run(async()=>{
    status('Gespeicherte Zeiten werden übernommen …');await syncStored(selectedRows());
    const limit=forcedLimit===undefined?Number($('#variance').value):forcedLimit;
    if(!Number.isInteger(limit)||limit<0||limit>30){status('Bitte eine ganze Minutenzahl zwischen 0 und 30 eingeben.');return;}
    const rows=[...$('#days').children].filter(r=>r.querySelector('input').checked);
    const proposed=[];
    for(const row of rows){
      const fields=[...row.querySelectorAll('[type=time]')];
      const values=row.dataset.varianceBase?JSON.parse(row.dataset.varianceBase):fields.map(e=>e.value);
      row.dataset.varianceBase=JSON.stringify(values);
      if(values.some(v=>!/^\d{2}:\d{2}$/.test(v))){status('Bitte zuerst alle Uhrzeiten ausfüllen.');return;}
      const dayIndex=[...$('#days').children].indexOf(row);
      const hours=Number($(dayIndex===4?'#hoursFriday':'#hoursWeek').value);
      const shift=limit===0?0:Math.floor(Math.random()*(2*limit+1))-limit;
      const locks=portalLocks.get(row.dataset.date)||{};
      const shifted=proposedTimes(values,hours,Object.keys(locks).length?0:shift,locks);
      if(shifted.some(v=>v<0||v>=1440)){status('Die Verschiebung würde einen Tageswechsel erzeugen. Bitte Zeiten prüfen.');return;}
      proposed.push({fields,shifted});
    }
    const candidate=proposed.map(({fields,shifted})=>({date:fields[0].closest('tr').dataset.date,times:shifted.map(v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0'))}));
    const issues=ruleIssues(candidate);
    if(issues.length){status('Vorschläge nicht übernommen:\n'+issues.join('\n'));return;}
    for(const {fields,shifted} of proposed)fields.forEach((e,i)=>{const v=shifted[i];e.value=String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');});
    invalidate();await saveDraft();status('Portalzeiten übernommen und festgehalten. Nur fehlende Ereignisse ergänzt; Varianz nur an Tagen ohne Buchungen. Bitte Vorschau prüfen.');
  });}
  $('#vary').onclick=()=>generateSuggestions();
  // Persist only user input, never approvals, running jobs or exception overrides.
  const draftKey='weekDraftV1';
  function readDraft(){return {
    week:$('#week').value,variance:$('#variance').value,
    hoursWeek:$('#hoursWeek').value,hoursFriday:$('#hoursFriday').value,
    days:[...$('#days').children].map(row=>({date:row.dataset.date,selected:row.querySelector('[type=checkbox]').checked,times:[...row.querySelectorAll('[type=time]')].map(e=>e.value),varianceBase:row.dataset.varianceBase||null}))
  };}
  let saveTimer;
  async function saveDraft(){try{await chrome.storage.local.set({[draftKey]:readDraft()});}catch(e){console.warn('Wochenentwurf konnte nicht gespeichert werden',e);}}
  const scheduleSave=()=>{clearTimeout(saveTimer);saveTimer=setTimeout(saveDraft,150);};
  root.addEventListener('input',scheduleSave);root.addEventListener('change',scheduleSave);
  root.addEventListener('click',e=>{if(e.target.closest('button'))scheduleSave();});
  $('#close').onclick=async()=>{if(!busy){clearTimeout(saveTimer);await saveDraft();host.remove();}};
  $('#last').click();clearTimeout(saveTimer);
  try{
    const draft=(await chrome.storage.local.get(draftKey))[draftKey];
    if(draft&&/^\d{4}-\d{2}-\d{2}$/.test(draft.week)&&Array.isArray(draft.days)&&draft.days.length===5){
      $('#week').value=draft.week;render();
      for(const key of ['variance','hoursWeek','hoursFriday'])if(typeof draft[key]==='string')$('#'+key).value=draft[key];
      [...$('#days').children].forEach((row,i)=>{const saved=draft.days[i];if(saved.date!==row.dataset.date||!Array.isArray(saved.times)||saved.times.length!==4||!saved.times.every(t=>/^\d{2}:\d{2}$/.test(t)))return;
        row.querySelector('[type=checkbox]').checked=saved.selected===true;
        [...row.querySelectorAll('[type=time]')].forEach((e,j)=>e.value=saved.times[j]);
        if(saved.varianceBase){try{const base=JSON.parse(saved.varianceBase);if(Array.isArray(base)&&base.length===4&&base.every(t=>/^\d{2}:\d{2}$/.test(t)))row.dataset.varianceBase=JSON.stringify(base);}catch(e){}}
      });
      invalidate();status('Letzten Entwurf wiederhergestellt. Bitte Vorschau erneut prüfen.');
    }
  }catch(e){console.warn('Wochenentwurf konnte nicht geladen werden',e);}
  return true;
})();
