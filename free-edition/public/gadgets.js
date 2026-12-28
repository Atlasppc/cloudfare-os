// Declarative editor; all model/user text is assigned to value/textContent, never HTML.
const $=id=>document.getElementById(id);
const kinds={table:'Data table',checklist:'Checklist',mindmap:'Mind map',kpi:'KPI dashboard',document:'Document'};
const fresh={
  table:()=>({columns:['Item','Quantity'],rows:[['','']]}),
  checklist:()=>({items:[{label:'First action',done:false}]}),
  mindmap:()=>({center:'Main topic',branches:[{label:'Branch',children:['Detail']}]}),
  kpi:()=>({metrics:[{label:'Output',actual:0,target:100,unit:'pcs'}]}),
  document:()=>({body:''})
};
export function connectGadgets({state,api,notice,load,el,button,empty}){
  let current=null,draft=null,busy=false,dirty=false;
  const form=$('gadget-edit-form'),body=$('gadget-body'),gen=$('generate-gadget');
  function mark(){dirty=true;}
  function confirmLeave(){return !dirty||confirm('Discard unsaved gadget changes?');}
  function input(value,onChange,max=160,type='text'){
    const x=el('input','g-input');x.type=type;x.value=value;x.setAttribute('aria-label','Editable gadget value');
    if(type==='number'){x.min='0';x.max='1000000000000';x.step='any';}else x.maxLength=max;
    x.addEventListener('input',()=>{onChange(type==='number'?Number(x.value):x.value);mark();});return x;
  }
  function remove(title,fn){const b=button('×','danger small',()=>{fn();mark();renderBody();});b.setAttribute('aria-label',title);return b;}
  function add(title,fn,disabled=false){const b=button('+ '+title,'secondary small',()=>{fn();mark();renderBody();});b.disabled=disabled;return b;}
  function refresh(){
    const list=$('gadget-list');list.replaceChildren();
    if(!state.gadgets.length){empty(list,'No gadgets yet. Create one above.');return;}
    for(const g of state.gadgets){const b=button(g.title,'item-button'+(g.id===current?' selected':''),()=>{if(confirmLeave())select(g.id).catch(e=>notice(e.message,true));});b.append(el('div','row-sub',kinds[g.kind]||g.kind));list.append(b);}
  }
  function renderUsage(){gen.disabled=busy||state.usage.used>=state.usage.limit;}
  function reset(){current=null;draft=null;dirty=false;busy=false;form.classList.add('hidden');$('gadget-empty').classList.remove('hidden');$('gadget-delete').classList.add('hidden');$('gadget-export').classList.add('hidden');$('gadget-heading').textContent='Select a gadget';$('gadget-kind').textContent='';$('gadget-title').value='';body.replaceChildren();refresh();}
  async function select(id){
    const g=await api('/gadgets/'+id);current=g.id;draft=g;dirty=false;
    $('gadget-heading').textContent='Edit gadget';$('gadget-kind').textContent=kinds[g.kind];$('gadget-title').value=g.title;
    form.classList.remove('hidden');$('gadget-empty').classList.add('hidden');$('gadget-delete').classList.remove('hidden');$('gadget-export').classList.remove('hidden');renderBody();refresh();
  }
  function renderBody(){
    body.replaceChildren();if(!draft)return;
    const d=draft.data;
    if(draft.kind==='table'){
      const wrap=el('div','g-table-wrap'),table=el('table','g-table');const head=el('thead'),hr=el('tr');
      d.columns.forEach((c,i)=>{const th=el('th'),group=el('div','g-column');group.append(input(c,v=>d.columns[i]=v,50));if(d.columns.length>1)group.append(remove('Remove column',()=>{d.columns.splice(i,1);d.rows.forEach(r=>r.splice(i,1));}));th.append(group);hr.append(th);});hr.append(el('th','', ''));head.append(hr);table.append(head);
      const tb=el('tbody');d.rows.forEach((row,ri)=>{const tr=el('tr');row.forEach((v,ci)=>{const td=el('td');td.append(input(v,val=>d.rows[ri][ci]=val,180));tr.append(td);});const td=el('td');td.append(remove('Remove row',()=>d.rows.splice(ri,1)));tr.append(td);tb.append(tr);});table.append(tb);wrap.append(table);body.append(wrap);
      const actions=el('div','editor-actions');actions.append(add('Row',()=>d.rows.push(d.columns.map(()=>'')),d.rows.length>=30),add('Column',()=>{d.columns.push('Column '+(d.columns.length+1));d.rows.forEach(r=>r.push(''));},d.columns.length>=8));body.append(actions);
    }else if(draft.kind==='checklist'){
      const list=el('div','g-checklist');d.items.forEach((item,i)=>{const r=el('div','g-row'),ch=el('input','task-check');ch.type='checkbox';ch.checked=item.done;ch.setAttribute('aria-label','Checklist item done');ch.addEventListener('change',()=>{item.done=ch.checked;mark();});r.append(ch,input(item.label,v=>item.label=v),remove('Remove checklist item',()=>d.items.splice(i,1)));list.append(r);});body.append(list,add('Item',()=>d.items.push({label:'New action',done:false}),d.items.length>=40));
    }else if(draft.kind==='mindmap'){
      const center=el('div','map-center');center.append(el('div','eyebrow','CENTRAL TOPIC'),input(d.center,v=>d.center=v,100));body.append(center);
      const branches=el('div','map-branches');d.branches.forEach((b,i)=>{const c=el('article','map-branch'),top=el('div','g-row');top.append(input(b.label,v=>b.label=v,100),remove('Remove branch',()=>d.branches.splice(i,1)));c.append(top);b.children.forEach((x,j)=>{const r=el('div','g-row child-topic');r.append(el('span','branch-dot','•'),input(x,v=>b.children[j]=v,120),remove('Remove detail',()=>b.children.splice(j,1)));c.append(r);});c.append(add('Detail',()=>b.children.push('New detail'),b.children.length>=6));branches.append(c);});body.append(branches,add('Branch',()=>d.branches.push({label:'New branch',children:[]}),d.branches.length>=8));
    }else if(draft.kind==='kpi'){
      const metrics=el('div','g-metrics');d.metrics.forEach((m,i)=>{const c=el('article','g-metric'),top=el('div','g-row');top.append(input(m.label,v=>m.label=v,80));if(d.metrics.length>1)top.append(remove('Remove metric',()=>d.metrics.splice(i,1)));c.append(top);const nums=el('div','metric-numbers');
        const a=el('label','','Actual'),t=el('label','','Target'),u=el('label','','Unit');a.append(input(m.actual,v=>m.actual=v,0,'number'));t.append(input(m.target,v=>m.target=v,0,'number'));u.append(input(m.unit,v=>m.unit=v,25));nums.append(a,t,u);c.append(nums);const bar=el('progress','metric-progress');bar.max=100;bar.value=m.target>0?Math.min(100,m.actual/m.target*100):0;c.append(bar,el('small','',m.target>0?(m.actual/m.target*100).toFixed(1)+'% achieved · gap '+(m.target-m.actual).toLocaleString():'Set a target to calculate progress'));metrics.append(c);});body.append(metrics,add('Metric',()=>d.metrics.push({label:'New metric',actual:0,target:100,unit:''}),d.metrics.length>=8));
    }else{
      const a=el('textarea','g-document');a.rows=14;a.maxLength=7000;a.value=d.body;a.setAttribute('aria-label','Document content');a.addEventListener('input',()=>{d.body=a.value;mark();});body.append(a);
    }
  }
  async function create(generate){
    if(busy||!confirmLeave())return;
    const title=$('gadget-name').value.trim(),kind=$('gadget-type').value,description=$('gadget-prompt').value.trim();
    if(!title){notice('Enter a gadget title.',true);return;}if(generate&&!description){notice('Describe what you want the AI to generate.',true);return;}
    busy=true;renderUsage();gen.textContent=generate?'Generating…':'✦ Generate with AI';
    const createButton=$('gadget-create-form').querySelector('[type=submit]');createButton.disabled=true;
    try{
      const r=generate?await api('/gadgets/generate','POST',{title,kind,prompt:description}):await api('/gadgets','POST',{title,kind,data:fresh[kind]()});
      await load();await select(r.id);$('gadget-name').value='';$('gadget-prompt').value='';notice(generate?'AI gadget created. Review and edit its values.':'Template created.');
    }catch(e){notice(e.message,true);try{await load();}catch{}}
    finally{busy=false;createButton.disabled=false;gen.textContent='✦ Generate with AI';renderUsage();}
  }
  $('gadget-create-form').addEventListener('submit',e=>{e.preventDefault();create(false);});
  gen.addEventListener('click',()=>create(true));
  $('gadget-title').addEventListener('input',mark);
  form.addEventListener('submit',async e=>{e.preventDefault();if(!draft||busy)return;try{await api('/gadgets/'+current,'PATCH',{title:$('gadget-title').value,data:draft.data});await load();await select(current);notice('Gadget saved.');}catch(err){notice(err.message,true);}});
  $('gadget-delete').addEventListener('click',async()=>{if(!current||!confirm('Delete this gadget?'))return;try{await api('/gadgets/'+current,'DELETE',{});reset();await load();notice('Gadget deleted.');}catch(e){notice(e.message,true);}});
  $('gadget-export').addEventListener('click',()=>{if(!draft)return;const href=URL.createObjectURL(new Blob([JSON.stringify({...draft,title:$('gadget-title').value},null,2)],{type:'application/json'}));const a=el('a');a.href=href;a.download='orbit-gadget.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);notice('Gadget exported.');});
  return {refresh,reset,renderUsage};
}
