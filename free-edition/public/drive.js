// Optional Google Picker. The OAuth access token is held only in this module's memory.
import {fileLimit} from '/imports.js';
let loaded=false,oauthToken='',epoch=0;
export function resetDrive(){epoch++;oauthToken='';}
function loadScript(url){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.async=true;s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Google library could not load.'));};document.head.append(s);});}
export async function prepareDrive(){
  if(loaded)return;
  await Promise.all([loadScript('https://accounts.google.com/gsi/client'),loadScript('https://apis.google.com/js/api.js')]);
  await new Promise((resolve,reject)=>google&&gapi.load('picker',{callback:resolve,onerror:()=>reject(Error('Google Picker unavailable.')),timeout:15000,ontimeout:()=>reject(Error('Google Picker timed out.'))}));
  loaded=true;
}
async function boundedBlob(res,limit){
  if(!res.ok)throw Error('Google Drive download failed: HTTP '+res.status);
  if(Number(res.headers.get('content-length')||0)>limit)throw Error('Drive limit is 32 MB for XLSX or 8 MB for other files.');
  const r=res.body.getReader(),parts=[];let n=0;try{while(true){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>limit)throw Error('Drive limit is 32 MB for XLSX or 8 MB for other files.');parts.push(value);}}finally{await r.cancel().catch(()=>{});}
  return new Blob(parts);
}
export function chooseDrive(config,onFile,onError){
  if(!loaded){onError('Load Google Picker first.');return;}
  if(!/^[a-zA-Z0-9_.-]+\.apps\.googleusercontent\.com$/.test(config.clientId)||!/^[A-Za-z0-9_-]{15,100}$/.test(config.apiKey)||!/^\d{5,20}$/.test(config.project)){onError('Enter a valid OAuth client ID, restricted API key and numeric project number.');return;}
  const started=++epoch;
  try{
    const scope='https://www.googleapis.com/auth/drive.file';
    const client=google.accounts.oauth2.initTokenClient({client_id:config.clientId,scope,callback:res=>{
      if(started!==epoch)return;
      if(res.error||!res.access_token||!google.accounts.oauth2.hasGrantedAllScopes(res,scope)){onError('Google Drive permission not granted.');return;}
      oauthToken=res.access_token;
      try{
        const picker=new google.picker.PickerBuilder().addView(google.picker.ViewId.DOCS).setOAuthToken(oauthToken).setDeveloperKey(config.apiKey).setAppId(config.project).setOrigin(window.location.origin).setCallback(async data=>{
          if(started!==epoch)return;
          if(data.action===google.picker.Action.CANCEL){oauthToken='';return;}
          if(data.action!==google.picker.Action.PICKED)return;
          try{
            const d=data.docs?.[0];if(!d?.id)throw Error('No selected file.');
            const base='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(d.id);
            const headers={Authorization:'Bearer '+oauthToken};
            const metaRes=await fetch(base+'?fields=name,mimeType,size',{headers});
            if(!metaRes.ok)throw Error('Unable to read selected file.');const meta=await metaRes.json();
            let url=base+'?alt=media',name=meta.name||'Drive file',mime=meta.mimeType;
            if(mime==='application/vnd.google-apps.document'){url=base+'/export?mimeType=text%2Fplain';name+='.txt';}
            else if(mime==='application/vnd.google-apps.spreadsheet'){url=base+'/export?mimeType='+encodeURIComponent('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');name+='.xlsx';}
            else if(mime?.startsWith('application/vnd.google-apps.'))throw Error('Choose a Google Doc, Sheet or supported uploaded file.');
            const limit=fileLimit(name);
            if(Number(meta.size||0)>limit)throw Error('Drive limit is 32 MB for XLSX or 8 MB for other files.');
            const blob=await boundedBlob(await fetch(url,{headers}),limit);if(started!==epoch)return;
            if(started!==epoch)return;await onFile(new File([blob],name));
          }catch(e){if(started===epoch)onError(e.message);}finally{if(started===epoch)oauthToken='';}
        }).build();picker.setVisible(true);
      }catch(e){oauthToken='';onError(e.message);}
    },error_callback:()=>onError('Google authorization window was closed or blocked.')});
    client.requestAccessToken({prompt:'consent'});
  }catch(e){onError(e.message);}
}
