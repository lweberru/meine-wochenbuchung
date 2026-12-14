const version='__VERSION__';
if(window.__weekbookAgent?.version===version)return {ok:true,version};
if(window.__weekbookAgent?.busy)throw Error('Eine ältere Buchung läuft noch. Bitte zuerst stoppen und kontrollieren.');
let stop=false;
const german=date=>date.split('-').reverse().join('.');
const chrome={runtime:{sendMessage:async message=>{
  const core=window.sap?.ui?.getCore();if(!core)throw Error('SAP-Oberfläche nicht bereit.');
  if(message.type==='showCalendarDate'){
    const calendars=[...document.querySelectorAll('[data-sap-ui]')].filter(e=>e.getClientRects().length).map(e=>core.byId(e.id)).filter(c=>c?.isA?.('sap.ui.unified.Calendar'));
    if(calendars.length!==1)throw Error('SAP-Kalender nicht eindeutig.');
    const [y,m,d]=message.date.split('-').map(Number);calendars[0].focusDate(new Date(y,m-1,d));core.applyChanges();return {ok:true};
  }
  if(message.type==='setTimeForm'){
    const control=label=>{const labels=[...document.querySelectorAll('label')].filter(e=>e.getClientRects().length&&e.textContent.trim()===label);if(labels.length!==1)throw Error('Feld nicht eindeutig: '+label);const c=core.byId(labels[0].htmlFor.replace(/-inner$/,''));if(!c)throw Error('SAP-Feld fehlt: '+label);return c;};
    const dateControl=control('Datum'),timeControl=control('Uhrzeit');
    const [y,m,d]=message.date.split('-').map(Number),value=german(message.date);
    dateControl.setDateValue(new Date(y,m-1,d));dateControl.fireChange({value,valid:true});
    timeControl.setValue(message.time);timeControl.fireChange({value:message.time,valid:true});core.applyChanges();
    const actual=dateControl.getDateValue();
    if(!actual||actual.getFullYear()!==y||actual.getMonth()!==m-1||actual.getDate()!==d||timeControl.getValue()!==message.time)throw Error('SAP hat die Formularwerte nicht übernommen.');
    return {ok:true};
  }
  throw Error('Unbekannter Formularauftrag.');
}}};
// ADAPTER
const jobs=new Map();
const agent={version,busy:false,
 start(id,command,payload){
  if(agent.busy)throw Error('Im Zeitportal läuft bereits ein Auftrag. Bitte Vorschau erneut prüfen.');
  if(!['inspect','submit','ping'].includes(command))throw Error('Unbekannter Portalauftrag.');
  if(command!=='ping'&&(!/^\d{4}-\d{2}-\d{2}$/.test(payload.date)||new Date(payload.date+'T12:00:00').toISOString().slice(0,10)!==payload.date))throw Error('Ungültiges Datum.');
  if(command==='submit'&&(!['Kommen','Beginn Pause','Ende Pause','Gehen'].includes(payload.type)||!/^([01]\d|2[0-3]):[0-5]\d:00$/.test(payload.time)))throw Error('Ungültiges Zeitereignis.');
  stop=false;agent.busy=true;jobs.clear();jobs.set(id,{state:'running'});
  Promise.resolve().then(async()=>{
    if(command==='ping'){await requireBackground();return {ok:true,version};}
    if(command==='inspect')return inspect(payload.date);
    return submit(payload);
  }).then(result=>jobs.set(id,{state:'done',result}),error=>jobs.set(id,{state:'error',error:error.message})).finally(()=>agent.busy=false);
  return {state:'running'};
 },
 read(id){return jobs.get(id)||{state:'error',error:'Portalauftrag nicht mehr vorhanden. Keine Buchung wiederholen; Vorschau neu prüfen.'};},
 cancel(){stop=true;return {ok:true};}
};
window.__weekbookAgent=agent;
return {ok:true,version};
