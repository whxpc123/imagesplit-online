// Canvas sizes depend on the screen preview, never the poster's physical DPI.
export function paperRasterSize(paper,count=1,detail=false) {
  const edge=detail?1400:420, budget=detail?2_000_000:6_000_000/count;
  const scale=Math.min(edge/Math.max(paper.widthMm,paper.heightMm),Math.sqrt(budget/(paper.widthMm*paper.heightMm)));
  return {width:Math.max(1,Math.floor(paper.widthMm*scale)),height:Math.max(1,Math.floor(paper.heightMm*scale))};
}

export function paintPrintSheet(canvas,source,plan,tile,{detail=false,cropMarks=true,pageLabels=true}={}) {
  const size=paperRasterSize(plan.paper,plan.totalPages,detail);
  canvas.width=size.width; canvas.height=size.height;
  const ctx=canvas.getContext('2d'), sx=size.width/plan.paper.widthMm, sy=size.height/plan.paper.heightMm;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height);
  ctx.drawImage(source,tile.sx,tile.sy,tile.sw,tile.sh,tile.dxMm*sx,tile.dyMm*sy,tile.dwMm*sx,tile.dhMm*sy);
  // Tinted bands are guides only; source pixels are unaltered in the PDF.
  ctx.fillStyle='rgba(224,154,45,.24)';
  if(tile.column>0)ctx.fillRect(plan.marginMm*sx,plan.marginMm*sy,Math.min(plan.overlapMm,tile.dwMm)*sx,tile.dhMm*sy);
  if(tile.row>0)ctx.fillRect(plan.marginMm*sx,plan.marginMm*sy,tile.dwMm*sx,Math.min(plan.overlapMm,tile.dhMm)*sy);
  ctx.strokeStyle='#50657e';ctx.lineWidth=1;ctx.setLineDash([4,3]);
  ctx.strokeRect(plan.marginMm*sx,plan.marginMm*sy,plan.printable.widthMm*sx,plan.printable.heightMm*sy);ctx.setLineDash([]);
  if(cropMarks&&plan.marginMm>=3){
    ctx.strokeStyle='#333';ctx.lineWidth=.6;
    const m=plan.marginMm, len=Math.min(3,m-1.5),w=plan.paper.widthMm,h=plan.paper.heightMm;
    ctx.beginPath();
    for(const y of [m,h-m])for(const [x1,x2] of [[m-1-len,m-1],[w-m+1,w-m+1+len]]){ctx.moveTo(x1*sx,y*sy);ctx.lineTo(x2*sx,y*sy);}
    for(const x of [m,w-m])for(const [y1,y2] of [[m-1-len,m-1],[h-m+1,h-m+1+len]]){ctx.moveTo(x*sx,y1*sy);ctx.lineTo(x*sx,y2*sy);}
    ctx.stroke();
  }
  if(pageLabels&&plan.marginMm>=6){ctx.fillStyle='#333';ctx.font=`${Math.max(6,2.12*sy)}px sans-serif`;ctx.textAlign='center';ctx.fillText(tile.label,size.width/2,size.height-1.5*sy);}
}
