import {LIMITS,fitImage,planMerge,cutCoordinates} from './core.mjs';

const fail=message=>{const error=new Error(message);error.code='layout';throw error;};
const validSide=value=>Number.isInteger(value)&&value>=1&&value<=LIMITS.edge;

/** Scale guides without losing a line to integer rounding; retain caller order. */
export function rescaleMergeCuts(cuts,oldEdge,newEdge){
  if(!Array.isArray(cuts)||!validSide(oldEdge)||!validSide(newEdge))fail('Invalid guide dimensions');
  cutCoordinates(oldEdge,cuts);
  if(cuts.length>=newEdge)fail('Canvas is too small to retain every guide');
  const ordered=cuts.map((position,index)=>({position,index})).sort((a,b)=>a.position-b.position);
  const result=new Array(cuts.length);let previous=0;
  ordered.forEach(({position,index},rank)=>{
    const upper=newEdge-(ordered.length-rank);
    const next=Math.max(previous+1,Math.min(upper,Math.round(position*newEdge/oldEdge)));
    result[index]=next;previous=next;
  });
  return result;
}

/** Best-effort contain layout: change canvas aspect, never crop or reorder images.
 * Candidate aspects come from occupied cells, not a recursive current-size shrink.
 * A null result means the existing layout is at least as good as every candidate.
 */
export function autoMergeCanvas(images,{width,height,frameWidth=1800,frameHeight=1200,mode='grid',rows=2,columns=3,xCuts=[],yCuts=[],gap=0}={}){
  if(!Array.isArray(images)||images.length>100)fail('Invalid image slots');
  if(!['grid','custom'].includes(mode)||!validSide(frameWidth)||!validSide(frameHeight))fail('Invalid automatic canvas frame');
  // Validate even dormant custom guides so switching modes never drops them.
  rescaleMergeCuts(xCuts,width,width);rescaleMergeCuts(yCuts,height,height);
  const options={mode,rows,columns,xCuts,yCuts,gap};
  const original=planMerge(width,height,options);
  if(original.cells.length>100)fail('Too many cells');
  const occupied=[];let sourcePixels=0;
  images.forEach((image,index)=>{
    if(!image)return;
    if(index>=original.cells.length)fail('Images exceed available cells');
    if(!validSide(image.width)||!validSide(image.height))fail('Invalid source dimensions');
    sourcePixels+=image.width*image.height;
    if(sourcePixels>LIMITS.pixels)fail('Source images exceed 40 megapixels');
    occupied.push({image,index});
  });
  if(!occupied.length)return null;

  const score=(plan,canvasWidth,canvasHeight)=>occupied.reduce((area,{image,index})=>{
    const fit=fitImage(image.width,image.height,plan.cells[index],'contain');
    return area+fit.width*fit.height;
  },0)/(canvasWidth*canvasHeight);
  let bestScore=score(original,width,height),best=null;
  const frameScale=Math.min(1,Math.sqrt(LIMITS.pixels/(frameWidth*frameHeight)));
  const frameW=frameWidth*frameScale,frameH=frameHeight*frameScale;
  const bare=planMerge(width,height,{...options,gap:0});
  const ratios=[width/height];
  for(const {image,index} of occupied){
    const tile=bare.cells[index],cell=original.cells[index];
    const fx=tile.width/width,fy=tile.height/height,r=image.width/image.height;
    const insetX=tile.width-cell.width,insetY=tile.height-cell.height;
    ratios.push(r*fy/fx);
    // Account for fixed-pixel gaps in either frame-limited branch; all candidates
    // are still checked against the actual integer layout and occupied area.
    ratios.push((r*(fy*frameH-insetY)+insetX)/(fx*frameH));
    ratios.push(r*fy*frameW/(fx*frameW-insetX+r*insetY));
  }
  const seen=new Set();
  for(const ratio of ratios){
    if(!Number.isFinite(ratio)||ratio<=0)continue;
    const nextWidth=Math.floor(Math.min(frameW,frameH*ratio));
    const nextHeight=Math.floor(Math.min(frameH,frameW/ratio));
    const key=`${nextWidth}x${nextHeight}`;
    if(seen.has(key)||!validSide(nextWidth)||!validSide(nextHeight)||nextWidth*nextHeight>LIMITS.pixels)continue;
    seen.add(key);
    try{
      const nextX=rescaleMergeCuts(xCuts,width,nextWidth),nextY=rescaleMergeCuts(yCuts,height,nextHeight);
      const plan=planMerge(nextWidth,nextHeight,{...options,xCuts:nextX,yCuts:nextY});
      const nextScore=score(plan,nextWidth,nextHeight);
      // Current aspect is evaluated first; exact and numerical ties retain it.
      if(nextScore>bestScore+1e-10){bestScore=nextScore;best={width:nextWidth,height:nextHeight,xCuts:nextX,yCuts:nextY};}
    }catch{
      // A candidate may be too small for all distinct guides or the fixed gap.
      // Reject the candidate in full rather than dropping a guide or an image.
    }
  }
  return best;
}
