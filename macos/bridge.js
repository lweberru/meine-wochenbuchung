'use strict';
const desktop=(()=>{
  let sequence=0;
  const pending=new Map();
  window.desktopReply=(id,reply)=>{
    const request=pending.get(id);if(!request)return;pending.delete(id);
    reply.error?request.reject(Error(reply.error)):request.resolve(reply.result);
  };
  return {call(command,payload={}){
    return new Promise((resolve,reject)=>{
      const id=String(++sequence);pending.set(id,{resolve,reject});
      try{window.webkit.messageHandlers.desktop.postMessage({id,command,payload});}
      catch(error){pending.delete(id);reject(error);}
    });
  }};
})();
// Compatibility boundary: no Chrome extension APIs or server are used.
const chrome={
  runtime:{getManifest:()=>({version:'__VERSION__'})},
  storage:{local:{get:key=>desktop.call('storageGet',{key}),set:value=>desktop.call('storageSet',{value})}}
};
