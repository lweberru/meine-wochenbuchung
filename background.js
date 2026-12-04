const formOrigin='https://hrportalsgesprod-sapdelim-hegclnt810cfrt.launchpad.cfapps.eu20.hana.ondemand.com/*';
chrome.action.onClicked.addListener(async tab => {
  try {
    if (!tab.url || new URL(tab.url).hostname !== 'hrportalsgesprod.launchpad.cfapps.eu20.hana.ondemand.com') throw Error('Bitte zuerst Meine Zeitbuchungen im HR-Portal öffnen.');
    // Optional permission is requested only through this explicit user gesture.
    if (!await chrome.permissions.request({origins:[formOrigin]})) throw Error('Der Zugriff auf das eingebettete Zeitformular wurde nicht erlaubt.');
    const results=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:['panel.js']});
    if(!results.some(r=>r.result===true)) throw Error('Zeitformular nicht gefunden. Bitte Meine Zeitbuchungen vollständig laden und erneut klicken.');
    await chrome.action.setBadgeText({tabId:tab.id,text:''});
  } catch(e) {
    console.error('Wochenbuchung:',e);
    await chrome.action.setBadgeText({tabId:tab.id,text:'!'});
    await chrome.action.setTitle({tabId:tab.id,title:'Wochenbuchung: '+e.message});
    try {await chrome.scripting.executeScript({target:{tabId:tab.id},func:message=>alert('Wochenbuchung: '+message),args:[e.message]});}catch(_){}
  }
});

// Update SAP controls in their own page context so DOM and date model agree.
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type==='weekbookPing'){respond({ok:true,version:chrome.runtime.getManifest().version});return;}
  if(message?.type!=='setTimeForm')return;
  const origin='https://hrportalsgesprod-sapdelim-hegclnt810cfrt.launchpad.cfapps.eu20.hana.ondemand.com';
  if(!sender.tab?.id||!sender.url?.startsWith(origin+'/')||!/^\d{4}-\d{2}-\d{2}$/.test(message.date)||!/^\d{2}:\d{2}:\d{2}$/.test(message.time)){respond({error:'Ungültiger Formularauftrag'});return;}
  chrome.scripting.executeScript({target:{tabId:sender.tab.id,frameIds:[sender.frameId]},world:'MAIN',func:(date,time)=>{
    const core=window.sap?.ui?.getCore();if(!core)throw Error('SAP-Oberfläche nicht bereit');
    const control=label=>{const labels=[...document.querySelectorAll('label')].filter(e=>e.getClientRects().length&&e.textContent.trim()===label);if(labels.length!==1)throw Error('Feld nicht eindeutig: '+label);const id=labels[0].htmlFor.replace(/-inner$/,'');const c=core.byId(id);if(!c)throw Error('SAP-Feld fehlt: '+label);return c;};
    const dateControl=control('Datum'),timeControl=control('Uhrzeit');
    const [y,m,d]=date.split('-').map(Number);const value=date.split('-').reverse().join('.');
    dateControl.setDateValue(new Date(y,m-1,d));dateControl.fireChange({value,valid:true});
    timeControl.setValue(time);timeControl.fireChange({value:time,valid:true});core.applyChanges();
    const actual=dateControl.getDateValue();
    if(!actual||actual.getFullYear()!==y||actual.getMonth()!==m-1||actual.getDate()!==d||timeControl.getValue()!==time)throw Error('SAP hat die Formularwerte nicht übernommen');
    return {ok:true};
  },args:[message.date,message.time]}).then(r=>respond(r[0]?.result||{error:'Keine Formularantwort'})).catch(e=>respond({error:e.message}));return true;
});

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type!=='showCalendarDate')return;
  const origin='https://hrportalsgesprod-sapdelim-hegclnt810cfrt.launchpad.cfapps.eu20.hana.ondemand.com/';
  if(!sender.tab?.id||!sender.url?.startsWith(origin)||!/^\d{4}-\d{2}-\d{2}$/.test(message.date)){respond({error:'Ungültiges Kalenderdatum'});return;}
  chrome.scripting.executeScript({target:{tabId:sender.tab.id,frameIds:[sender.frameId]},world:'MAIN',func:date=>{
    const core=window.sap?.ui?.getCore();if(!core)throw Error('SAP-Kalender nicht bereit');
    const calendars=[...document.querySelectorAll('[data-sap-ui]')].filter(e=>e.getClientRects().length).map(e=>core.byId(e.id)).filter(c=>c?.isA?.('sap.ui.unified.Calendar'));
    if(calendars.length!==1)throw Error('SAP-Kalender nicht eindeutig');
    const [y,m,d]=date.split('-').map(Number);calendars[0].focusDate(new Date(y,m-1,d));core.applyChanges();return {ok:true};
  },args:[message.date]}).then(r=>respond(r[0]?.result||{error:'Keine Kalenderantwort'})).catch(e=>respond({error:e.message}));return true;
});
