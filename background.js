const portalOrigin='https://hrportalsgesprod.launchpad.cfapps.eu20.hana.ondemand.com';
const portalPattern=portalOrigin+'/*';
const portalUrl=portalOrigin+'/site/hcm#TimeEntry-change?sap-ui-app-id-hint=heg_810_flp_28F61D700C36DED57E3010DE00DF1BA8';
const formOrigin='https://hrportalsgesprod-sapdelim-hegclnt810cfrt.launchpad.cfapps.eu20.hana.ondemand.com/*';
const opening=new Set();
const pendingKey=id=>'openWeekbook:'+id;
const isPortal=url=>{try{return new URL(url).origin===portalOrigin;}catch(_){return false;}};
async function showPanel(id){
  const results=await chrome.scripting.executeScript({target:{tabId:id,allFrames:true},files:['panel.js']});
  return results.some(r=>r.result===true);
}
async function showStartError(id,error){
  console.error('Wochenbuchung:',error);
  await chrome.action.setBadgeText({tabId:id,text:'!'});
  await chrome.action.setTitle({tabId:id,title:'Wochenbuchung: '+error.message});
}
// Session storage survives service-worker restarts and redirects through login.
async function finishOpening(id){
  if(opening.has(id))return;
  const key=pendingKey(id);
  if(!(await chrome.storage.session.get(key))[key])return;
  opening.add(id);
  try{
    for(let attempt=0;attempt<60;attempt++){
      const tab=await chrome.tabs.get(id);
      if(!isPortal(tab.url))return; // Resume after the user completes portal login.
      if(tab.status==='complete'){
        try{
          if(await showPanel(id)){
            await chrome.storage.session.remove(key);
            await chrome.action.setBadgeText({tabId:id,text:''});
            await chrome.action.setTitle({tabId:id,title:'Wochenbuchung öffnen'});
            return;
          }
        }catch(error){if(attempt===59)throw error;}
      }
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
    throw Error('Zeitportal noch nicht bereit. Bitte Anmeldung abschließen und das Erweiterungssymbol erneut anklicken.');
  }catch(error){await showStartError(id,error);}
  finally{opening.delete(id);}
}
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.status==='complete')finishOpening(id).catch(console.error);
});
chrome.tabs.onRemoved.addListener(id=>{chrome.storage.session.remove(pendingKey(id));});
chrome.action.onClicked.addListener(async tab=>{
  let id=tab.id;
  try{
    // Request both narrowly scoped origins directly within the user gesture.
    if(!await chrome.permissions.request({origins:[portalPattern,formOrigin]}))throw Error('Bitte den Zugriff auf das Zeitportal und sein eingebettetes Formular erlauben.');
    if(isPortal(tab.url)){
      try{if(await showPanel(id))return;}catch(_){}
    }else{
      const existing=await chrome.tabs.query({url:portalPattern});
      const target=existing[0];
      if(target){id=target.id;await chrome.tabs.update(id,{active:true});}
      else{id=(await chrome.tabs.create({url:portalUrl})).id;}
    }
    await chrome.storage.session.set({[pendingKey(id)]:true});
    await chrome.action.setBadgeText({tabId:id,text:'…'});
    await chrome.action.setTitle({tabId:id,title:'Zeitportal wird geöffnet – gegebenenfalls anmelden'});
    await chrome.tabs.update(id,{url:portalUrl,active:true});
    await finishOpening(id);
  }catch(error){await showStartError(id,error);}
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
