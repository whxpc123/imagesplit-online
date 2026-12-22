// Presentation only: the page keeps its original button and export handler.
export function initDownloadDock(element) {
  if (!element) return () => {};
  const root=element.ownerDocument.documentElement;
  const view=element.ownerDocument.defaultView;
  const mobile=view.matchMedia('(max-width: 700px)');
  let frame=0;
  const measure=()=>{
    frame=0;
    const fixed=mobile.matches && element.dataset.active==='true' && !element.hidden;
    const height=fixed?Math.ceil(element.getBoundingClientRect().height):0;
    root.style.setProperty('--download-dock-height',`${height}px`);
  };
  const schedule=()=>{if(!frame)frame=view.requestAnimationFrame(measure);};
  const resize=typeof view.ResizeObserver==='function'?new view.ResizeObserver(schedule):null;
  resize?.observe(element);
  const mutation=new view.MutationObserver(schedule);
  mutation.observe(element,{attributes:true,attributeFilter:['data-active','hidden'],childList:true,subtree:true,characterData:true});
  mobile.addEventListener('change',schedule);
  view.addEventListener('resize',schedule);
  view.visualViewport?.addEventListener('resize',schedule);
  measure();
  return ()=>{
    resize?.disconnect();mutation.disconnect();
    mobile.removeEventListener('change',schedule);
    view.removeEventListener('resize',schedule);
    view.visualViewport?.removeEventListener('resize',schedule);
    if(frame)view.cancelAnimationFrame(frame);
    root.style.setProperty('--download-dock-height','0px');
  };
}
