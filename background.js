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
