import {initDownloadDock} from './download-dock.mjs';

// Presentation-only controller: native <details> state, hash/anchor/invalid opening and one download dock binding.
export function initMergeUi(doc=document){
  const view=doc.defaultView;
  const byId=id=>doc.getElementById(id);
  const results=byId('merge-results');
  const layout=byId('merge-layout-details');
  const style=byId('merge-style-details');
  const output=byId('merge-output-details');
  const counter=byId('merge-source-count');
  const form=byId('merge-settings');
  const desktop=view.matchMedia('(min-width: 781px)');
  const groups=[layout,style,output].filter(Boolean);
  let lastMode=null;
  let lastCount=null;

  const openDetails=node=>{
    let d=node&&(node.tagName==='DETAILS'?node:node.closest('details'));
    while(d){if(!d.open)d.open=true;d=d.parentElement&&d.parentElement.closest('details');}
  };

  // Initial state only; later breakpoint changes never override the user's folding choices.
  if(desktop.matches){groups.forEach(d=>{d.open=true;});}
  else{groups.forEach(d=>{d.open=false;});}
  if(results)results.open=false;

  const fromHash=()=>{
    const hash=view.location.hash;
    if(hash==='#merge-results')openDetails(results);
    else if(hash==='#merge-settings')openDetails(layout);
  };
  const onClick=event=>{
    const link=event.target.closest&&event.target.closest('a[href]');
    if(!link)return;
    const href=link.getAttribute('href');
    if(href==='#merge-results')openDetails(results);
    else if(href==='#merge-settings')openDetails(layout);
  };
  const onInvalid=event=>{
    const target=event.target;
    if(target&&target.closest&&form&&(form.contains(target)||target.form===form))openDetails(target);
  };

  doc.addEventListener('click',onClick,true);
  doc.addEventListener('invalid',onInvalid,true);
  view.addEventListener('hashchange',fromHash);
  fromHash();

  const stopDock=initDownloadDock(byId('merge-action-bar'));

  return {
    update({mode,count}={}){
      if(counter&&typeof count==='number'&&count!==lastCount){counter.textContent=new Intl.NumberFormat(doc.documentElement.lang).format(count);lastCount=count;}
      // Open layout only on the transition into custom, never on every redraw.
      if(mode==='custom'&&lastMode!=='custom'&&lastMode!==null)openDetails(layout);
      if(mode==='custom'&&lastMode===null)openDetails(layout);
      if(mode)lastMode=mode;
    },
    destroy(){
      doc.removeEventListener('click',onClick,true);
      doc.removeEventListener('invalid',onInvalid,true);
      view.removeEventListener('hashchange',fromHash);
      stopDock();
    }
  };
}
