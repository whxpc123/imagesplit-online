import {pointerDropTarget,edgeScroll} from './merge-drag-geometry.mjs';

/** Pointer feedback for the large preview. Touch scrolling remains browser-owned. */
export class MergePointerDrag {
  constructor({board,state,getEntries,getLayout,getVersion,getMode,getNodes,onSelect,onMove}){
    Object.assign(this,{board,state,getEntries,getLayout,getVersion,getMode,getNodes,onSelect,onMove});
    this.pointer=null;this.frame=null;this.follower=null;this.marker=null;this.landing=null;this.blockClick=false;
    window.addEventListener('pointerdown',event=>{if(event.isPrimary!==false)this.blockClick=false;},true);
    window.addEventListener('pointermove',event=>this.move(event),{passive:false});
    window.addEventListener('pointerup',event=>this.end(event),{passive:false});
    window.addEventListener('pointercancel',event=>{if(event.pointerId===this.pointer?.id)this.cancel();});
    window.addEventListener('blur',()=>this.cancel());
    window.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.pointer){event.preventDefault();this.cancel();}});
  }
  bind(node,index){
    node.draggable=false;
    node.addEventListener('dragstart',event=>event.preventDefault());
    node.addEventListener('pointerdown',event=>{
      if(event.button!==0||event.isPrimary===false||event.pointerType==='touch')return;
      this.cancel();this.blockClick=false;
      const entry=this.getEntries()[index];if(!entry)return;
      this.pointer={node,id:event.pointerId,from:index,entry,version:this.getVersion(),startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,active:false,target:null};
    });
    node.addEventListener('lostpointercapture',event=>{if(event.pointerId===this.pointer?.id)this.cancel();});
  }
  consumeClick(event){
    if(this.blockClick&&event.detail!==0){this.blockClick=false;return true;}
    return false;
  }
  valid(){
    const p=this.pointer;return p&&p.version===this.getVersion()&&this.getEntries()[p.from]===p.entry;
  }
  move(event){
    const p=this.pointer;if(!p||event.pointerId!==p.id)return;
    if(!this.valid()){this.cancel();return;}
    p.x=event.clientX;p.y=event.clientY;
    if(!p.active){
      if(Math.hypot(p.x-p.startX,p.y-p.startY)<6)return;
      if(!this.state.beginDrag(this.getEntries(),p.from,p.version)){this.cancel();return;}
      p.active=true;this.blockClick=true;this.onSelect();
      p.node.setPointerCapture(p.id);
      this.board.classList.add('is-image-dragging');document.body.classList.add('merge-pointer-active');
      this.getNodes()[p.from]?.row.classList.add('is-pointer-source');
      this.createFollower();
    }
    event.preventDefault();this.queue();
  }
  createFollower(){
    const p=this.pointer,layout=this.getLayout(),cell=layout.cells[p.from],rect=p.node.getBoundingClientRect();
    const original=this.board.querySelector('canvas'),ghost=document.createElement('div'),canvas=document.createElement('canvas');
    // Crop a recognizable portion of very long images instead of reducing them to a few pixels.
    const width=Math.round(Math.min(Math.max(rect.width,100),280,innerWidth*.72));
    const height=Math.round(Math.min(Math.max(rect.height*width/Math.max(1,rect.width),72),240));
    const scale=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    const sx=cell.x/layout.width*original.width,sy=cell.y/layout.height*original.height;
    const sw=cell.width/layout.width*original.width,sh=cell.height/layout.height*original.height;
    const cover=Math.max(canvas.width/sw,canvas.height/sh),cw=canvas.width/cover,ch=canvas.height/cover;
    const fractionX=Math.max(0,Math.min(1,(p.startX-rect.left)/Math.max(1,rect.width)));
    const fractionY=Math.max(0,Math.min(1,(p.startY-rect.top)/Math.max(1,rect.height)));
    const cropX=sx+Math.max(0,Math.min(sw-cw,fractionX*sw-cw/2));
    const cropY=sy+Math.max(0,Math.min(sh-ch,fractionY*sh-ch/2));
    canvas.getContext('2d').drawImage(original,cropX,cropY,cw,ch,0,0,canvas.width,canvas.height);
    ghost.className='merge-drag-follower';ghost.setAttribute('aria-hidden','true');ghost.style.width=`${width}px`;ghost.style.height=`${height}px`;ghost.append(canvas);
    document.body.append(ghost);this.follower=ghost;p.width=width;p.height=height;
    p.offsetX=Math.min(width-12,Math.max(12,fractionX*width));p.offsetY=Math.min(height-12,Math.max(12,fractionY*height));
    this.positionFollower();
    const marker=document.createElement('div');marker.className='merge-drag-insertion';marker.hidden=true;marker.setAttribute('aria-hidden','true');this.board.append(marker);this.marker=marker;
  }
  targetAt(x,y){
    const layout=this.getLayout();if(!layout)return null;
    const rect=this.board.getBoundingClientRect();
    return pointerDropTarget(layout.cells.map((cell,index)=>({index,left:rect.left+cell.x/layout.width*rect.width,right:rect.left+(cell.x+cell.width)/layout.width*rect.width,top:rect.top+cell.y/layout.height*rect.height,bottom:rect.top+(cell.y+cell.height)/layout.height*rect.height})),{x,y});
  }
  queue(){if(this.frame===null)this.frame=requestAnimationFrame(()=>this.paint());}
  positionFollower(){
    const p=this.pointer;if(!p||!this.follower)return;
    const left=Math.max(4,Math.min(innerWidth-p.width-4,p.x-p.offsetX)),top=Math.max(4,Math.min(innerHeight-p.height-4,p.y-p.offsetY));
    this.follower.style.transform=`translate3d(${left}px,${top}px,0)`;
  }
  paint(){
    this.frame=null;const p=this.pointer;if(!p?.active)return;
    if(!this.valid()){this.cancel();return;}
    const step=edgeScroll(p.y,innerHeight),before=scrollY;
    if(step)window.scrollBy(0,step);
    this.positionFollower();
    const target=this.targetAt(p.x,p.y);
    if(target!==p.target){
      if(p.target!==null)this.getNodes()[p.target]?.row.classList.remove('is-drop-target');
      p.target=target;
      if(target!==null&&target!==p.from)this.getNodes()[target]?.row.classList.add('is-drop-target');
      this.markInsertion(target);
    }
    if(step&&scrollY!==before)this.queue();
  }
  markInsertion(target){
    const p=this.pointer,layout=this.getLayout(),mode=this.getMode();
    this.marker.hidden=target===null||target===p.from||!['vertical','horizontal'].includes(mode);
    if(this.marker.hidden)return;
    const cell=layout.cells[target],after=target>p.from;
    this.marker.classList.toggle('is-vertical',mode==='horizontal');
    if(mode==='vertical')Object.assign(this.marker.style,{left:'0',top:`${(cell.y+(after?cell.height:0))/layout.height*100}%`,width:'100%',height:'4px'});
    else Object.assign(this.marker.style,{left:`${(cell.x+(after?cell.width:0))/layout.width*100}%`,top:'0',width:'4px',height:'100%'});
  }
  end(event){
    const p=this.pointer;if(!p||event.pointerId!==p.id)return;
    if(!p.active){this.cancel();return;}
    event.preventDefault();this.blockClick=true;
    p.x=event.clientX;p.y=event.clientY;this.positionFollower();
    const target=this.valid()?this.targetAt(event.clientX,event.clientY):null;
    const move=this.state.takeDrop(this.getEntries(),target,this.getVersion(),this.getLayout()?.cells.length??0);
    // Detach the visual from cleanup before the one committed state change rebuilds the overlay.
    const follower=this.follower;this.follower=null;this.cancel();
    if(move){this.onMove(move.from,move.to,{keepViewport:true});this.land(follower);}else follower?.remove();
  }
  land(ghost){
    if(!ghost)return;
    const index=this.state.selectedIndex(this.getEntries()),node=this.getNodes()[index]?.surface;
    if(!node||!ghost.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){ghost.remove();return;}
    const rect=node.getBoundingClientRect(),width=parseFloat(ghost.style.width),height=parseFloat(ghost.style.height);
    const x=Math.max(4,Math.min(innerWidth-width-4,rect.left+rect.width/2-width/2));
    const y=Math.max(4,Math.min(innerHeight-height-4,rect.top+rect.height/2-height/2));
    this.landing=ghost;
    const animation=ghost.animate([{transform:ghost.style.transform,opacity:.96},{transform:`translate3d(${x}px,${y}px,0) scale(.96)`,opacity:0}],{duration:150,easing:'cubic-bezier(.2,.8,.2,1)'});
    animation.finished.then(()=>ghost.remove(),()=>ghost.remove()).finally(()=>{if(this.landing===ghost)this.landing=null;});
  }
  cancel(){
    const p=this.pointer;this.pointer=null;
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    if(p){
      this.getNodes()[p.from]?.row.classList.remove('is-pointer-source');
      if(p.target!==null)this.getNodes()[p.target]?.row.classList.remove('is-drop-target');
      if(p.node.hasPointerCapture(p.id))p.node.releasePointerCapture(p.id);
    }
    this.follower?.remove();this.follower=null;this.marker?.remove();this.marker=null;this.landing?.remove();this.landing=null;
    this.state.cancelDrag();this.board.classList.remove('is-image-dragging');document.body.classList.remove('merge-pointer-active');
  }
}
