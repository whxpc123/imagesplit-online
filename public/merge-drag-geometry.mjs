/** Resolve viewport pointer coordinates without changing image/order state. */
export function pointerDropTarget(rects,point,{margin=18}={}){
  if(!Array.isArray(rects)||!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return null;
  const cells=rects.filter(cell=>cell&&Number.isInteger(cell.index)&&cell.index>=0&&
    ['left','right','top','bottom'].every(edge=>Number.isFinite(cell[edge]))&&cell.right>cell.left&&cell.bottom>cell.top);
  // Actual hits outrank tolerance around another cell, including narrow cells.
  const hit=cells.find(cell=>point.x>=cell.left&&point.x<=cell.right&&point.y>=cell.top&&point.y<=cell.bottom);
  if(hit)return hit.index;
  const tolerance=Number.isFinite(margin)?Math.max(0,margin):0;
  let nearest=null,best=tolerance*tolerance;
  for(const cell of cells){
    const dx=Math.max(cell.left-point.x,0,point.x-cell.right);
    const dy=Math.max(cell.top-point.y,0,point.y-cell.bottom);
    const distance=dx*dx+dy*dy;
    if(distance<=best&&(nearest===null||distance<best)){nearest=cell.index;best=distance;}
  }
  return nearest;
}

/** Smooth signed pixels per animation frame; the center never scrolls. */
export function edgeScroll(y,viewportHeight,{edge=64,maxStep=18}={}){
  if(![y,viewportHeight,edge,maxStep].every(Number.isFinite)||viewportHeight<=0||edge<=0||maxStep<=0)return 0;
  const band=Math.min(edge,viewportHeight/2);
  if(y<band)return -maxStep*Math.min(1,(band-y)/band);
  if(y>viewportHeight-band)return maxStep*Math.min(1,(y-(viewportHeight-band))/band);
  return 0;
}
