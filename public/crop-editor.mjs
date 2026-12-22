import {normalizeCrop,moveCrop,resizeCrop} from './crop-geometry.mjs';

const HANDLES=['nw','n','ne','e','se','s','sw','w'];
const TOUCH_HANDLES=new Set(['move','nw','ne','sw','se']);
const sameRect=(a,b)=>a&&b&&['x','y','width','height'].every(key=>a[key]===b[key]);

/** A draft-only crop editor. Every coordinate passed to change is a source pixel. */
export class CropEditor {
  constructor({overlay,size,change=()=>{},dragChange=()=>{},message=key=>key}){
    Object.assign(this,{overlay,size,change,dragChange,message});
    this.document=overlay.ownerDocument;this.view=this.document.defaultView;
    this.rect=null;this.preset='free';this.drag=null;this.raf=null;this.destroyed=false;this.listeners=[];
    this.nodes=[];this.masks={};this.handles={};
    for(const edge of ['top','right','bottom','left']){
      const mask=this.node('div',`crop-mask crop-mask-${edge}`);
      mask.setAttribute('aria-hidden','true');this.masks[edge]=mask;this.overlay.append(mask);this.nodes.push(mask);
    }
    this.frame=this.node('div','crop-frame');
    this.frame.tabIndex=0;this.frame.setAttribute('role','group');
    this.frame.setAttribute('aria-label',message('selection'));
    this.frame.setAttribute('aria-describedby','crop-summary');
    for(const handle of ['move',...HANDLES]){
      const button=this.node('button',`crop-handle crop-handle-${handle}${TOUCH_HANDLES.has(handle)?' crop-touch-handle':''}`);
      button.type='button';button.setAttribute('data-crop-handle',handle);
      const directionKey=`handle${handle[0].toUpperCase()}${handle.slice(1)}`;
      const label=handle==='move'?message('move'):message('resize',{handle:message(directionKey)});
      button.setAttribute('aria-label',label);button.title=label;
      if(handle==='move'){
        const icon=this.node('span','crop-move-icon');icon.setAttribute('aria-hidden','true');icon.textContent='✥';button.append(icon);
      }
      this.frame.append(button);this.handles[handle]=button;
    }
    this.overlay.append(this.frame);this.nodes.push(this.frame);
    this.listen(this.overlay,'pointerdown',event=>this.start(event));
    this.listen(this.overlay,'pointermove',event=>this.move(event),{passive:false});
    this.listen(this.overlay,'pointerup',event=>this.end(event));
    this.listen(this.overlay,'pointercancel',event=>this.cancelPointer(event));
    this.listen(this.overlay,'lostpointercapture',event=>this.cancelPointer(event));
    this.listen(this.overlay,'keydown',event=>this.key(event));
    // Escape and blur also work after the pointer has left its original handle.
    this.listen(this.view,'keydown',event=>{
      if(event.key==='Escape'&&this.drag){event.preventDefault();this.cancelDrag();}
    });
    this.listen(this.view,'blur',()=>this.cancelDrag());
    this.overlay.hidden=true;
  }

  node(tag,className){const node=this.document.createElement(tag);node.className=className;return node;}
  listen(target,type,callback,options){target.addEventListener(type,callback,options);this.listeners.push({target,type,callback,options});}

  /** Programmatic changes never echo through change, including during a gesture. */
  set(rect,preset='free'){
    if(this.destroyed)return;
    const next=normalizeCrop(rect,this.size());
    this.finishDrag(false);
    this.rect=next;this.preset=preset;
    for(const handle of HANDLES)this.handles[handle].hidden=preset!=='free'&&handle.length===1;
    this.queue();
  }

  show(visible){
    if(this.destroyed)return;
    if(!visible)this.cancelDrag();
    this.overlay.hidden=!visible;
    if(visible)this.queue();
  }

  point(event,size){
    // Read on every event: zoom, responsive layout and native scrolling can all
    // change the display transform without changing original-image pixels.
    const bounds=this.overlay.getBoundingClientRect();
    if(!(bounds.width>0&&bounds.height>0)||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return null;
    return {x:(event.clientX-bounds.left)*size.width/bounds.width,y:(event.clientY-bounds.top)*size.height/bounds.height};
  }

  start(event){
    if(this.destroyed||this.overlay.hidden||!this.rect||this.drag||event.isPrimary===false||event.button!==0)return;
    let target=event.target,handle=null;
    while(target&&target!==this.overlay){
      if(target.dataset?.cropHandle){handle=target.dataset.cropHandle;break;}
      if(target===this.frame)break;
      target=target.parentNode;
    }
    if(!handle){if(target!==this.frame||event.pointerType==='touch')return;handle='move';target=this.frame;}
    if(handle!=='move'&&(!HANDLES.includes(handle)||(this.preset!=='free'&&handle.length===1)))return;
    if(event.pointerType==='touch'&&!TOUCH_HANDLES.has(handle))return;
    const size=this.size(),point=this.point(event,size);if(!point)return;
    this.drag={id:event.pointerId,target,handle,start:{...this.rect},point,size:{...size}};
    // Explicit handle touch-action:none is declared in CSS before pointerdown.
    // The rest of the selection uses pan-y and never calls preventDefault.
    event.preventDefault();target.focus?.({preventScroll:true});
    try{target.setPointerCapture(event.pointerId);}catch{this.drag=null;return;}
    this.overlay.classList.add('is-crop-dragging');this.dragChange(true);
  }

  move(event){
    const drag=this.drag;if(!drag||event.pointerId!==drag.id)return;
    const size=this.size();
    if(size.width!==drag.size.width||size.height!==drag.size.height){this.cancelDrag();return;}
    const point=this.point(event,size);if(!point)return;
    event.preventDefault();
    const dx=point.x-drag.point.x,dy=point.y-drag.point.y;
    const rect=drag.handle==='move'?moveCrop(drag.start,dx,dy,size):resizeCrop(drag.start,drag.handle,dx,dy,size,this.preset);
    this.update(rect);
  }

  end(event){
    if(!this.drag||event.pointerId!==this.drag.id)return;
    this.move(event);
    this.finishDrag(false);
  }

  cancelPointer(event){if(event.pointerId===this.drag?.id)this.cancelDrag();}
  cancelDrag(){this.finishDrag(true);}

  finishDrag(rollback){
    const drag=this.drag;if(!drag)return;
    // Clear first: releasing capture synchronously emits lostpointercapture in
    // some hosts. It must not turn an intentional pointerup into a rollback.
    this.drag=null;
    if(rollback)this.update(drag.start);
    this.overlay.classList.remove('is-crop-dragging');
    try{if(drag.target.hasPointerCapture(drag.id))drag.target.releasePointerCapture(drag.id);}catch{}
    this.dragChange(false);
  }

  key(event){
    if(this.destroyed||this.overlay.hidden||!this.rect)return;
    if(event.key==='Escape'&&this.drag){event.preventDefault();this.cancelDrag();return;}
    if(event.altKey||event.ctrlKey||event.metaKey||this.drag)return;
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const direction=directions[event.key];if(!direction)return;
    event.preventDefault();const step=event.shiftKey?10:1;
    this.update(moveCrop(this.rect,direction[0]*step,direction[1]*step,this.size()));
  }

  update(rect){
    if(sameRect(rect,this.rect))return;
    this.rect={...rect};this.queue();
    // Revision invalidation and the external numeric fields must see every
    // draft immediately. Only visual painting waits for the next frame.
    this.change({...this.rect});
  }

  queue(){
    if(this.destroyed||this.raf!==null)return;
    this.raf=this.view.requestAnimationFrame(()=>{this.raf=null;this.paint();});
  }

  paint(){
    if(this.destroyed||!this.rect)return;
    const size=this.size(),rect=this.rect;
    const x=rect.x/size.width*100,y=rect.y/size.height*100,width=rect.width/size.width*100,height=rect.height/size.height*100;
    const position=(node,left,top,w,h)=>Object.assign(node.style,{left:`${left}%`,top:`${top}%`,width:`${w}%`,height:`${h}%`});
    position(this.frame,x,y,width,height);
    position(this.masks.top,0,0,100,y);
    position(this.masks.bottom,0,y+height,100,Math.max(0,100-y-height));
    position(this.masks.left,0,y,x,height);
    position(this.masks.right,x+width,y,Math.max(0,100-x-width),height);
  }

  destroy(){
    if(this.destroyed)return;
    this.cancelDrag();this.destroyed=true;
    if(this.raf!==null){this.view.cancelAnimationFrame(this.raf);this.raf=null;}
    for(const {target,type,callback,options} of this.listeners)target.removeEventListener(type,callback,options);
    this.listeners=[];this.nodes.forEach(node=>node.remove());this.overlay.hidden=true;
  }
}
