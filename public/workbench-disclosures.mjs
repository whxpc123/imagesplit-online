// Presentation code based on the requested Opus implementation. Values, canvases
// and export handlers remain owned by each tool's existing runtime.
const selector='details[data-workbench-disclosure]';
function openAncestors(node){
  for(let details=node?.closest?.('details');details;details=details.parentElement?.closest('details'))details.open=true;
}
export function initWorkbenchDisclosures(doc=document){
  const view=doc.defaultView;
  if(!view)return;
  const mobile=view.matchMedia('(max-width:700px)').matches;
  for(const details of doc.querySelectorAll(selector)){
    if(details.dataset.workbenchInit)continue;
    details.dataset.workbenchInit='1';details.open=!mobile;
  }
  const reveal=hash=>{
    let id;try{id=decodeURIComponent(hash.slice(1));}catch{return;}
    if(id)openAncestors(doc.getElementById(id));
  };
  const onInvalid=event=>openAncestors(event.target);
  const onHash=()=>reveal(view.location.hash);
  const onClick=event=>{
    const link=event.target.closest?.('a[href^="#"]');
    if(link)reveal(link.getAttribute('href'));
  };
  doc.addEventListener('invalid',onInvalid,true);
  doc.addEventListener('click',onClick,true);
  view.addEventListener('hashchange',onHash);onHash();
  return ()=>{doc.removeEventListener('invalid',onInvalid,true);doc.removeEventListener('click',onClick,true);view.removeEventListener('hashchange',onHash);};
}
