import {MergePointerDrag} from './merge-pointer.mjs';
const dragType='application/x-imagesplit-merge-cell';

/** Keep selection attached to the accepted image, never to its old array position. */
export class MergePreviewState {
  selected=null;
  drag=null;
  select(entries,index){this.selected=entries[index]??null;}
  selectedIndex(entries){return this.selected?entries.indexOf(this.selected):-1;}
  beginDrag(entries,from,version){
    this.drag=null;
    if(!Number.isInteger(from)||from<0||!entries[from])return false;
    this.select(entries,from);this.drag={from,entry:entries[from],version};return true;
  }
  takeDrop(entries,to,version,capacity){
    const drag=this.drag;this.drag=null;
    if(!drag||drag.version!==version||entries[drag.from]!==drag.entry)return null;
    if(!Number.isInteger(capacity)||capacity<1||capacity>100||!Number.isInteger(to)||to<0||to>=capacity||to===drag.from)return null;
    return {from:drag.from,to};
  }
  cancelDrag(){this.drag=null;}
}

/** DOM-only editing overlay. The export canvas never receives these decorations. */
export class MergePreviewEditor {
  constructor({overlay,getEntries,getLayout,getVersion,getMode,message,onRemove,onReplace,onMove}){
    Object.assign(this,{overlay,getEntries,getLayout,getVersion,message,onRemove,onReplace,onMove});
    this.state=new MergePreviewState();this.nodes=[];this.highlighted=new Set();this.ghost=null;
    this.pointer=new MergePointerDrag({board:overlay.parentElement,state:this.state,getEntries,getLayout,getVersion,getMode,getNodes:()=>this.nodes,onSelect:()=>this.syncSelection(),onMove});
  }
  finishDrag(){
    this.pointer.cancel();
    this.state.cancelDrag();this.ghost=null;
    this.overlay.parentElement.classList.remove('is-image-dragging');
    for(const node of this.highlighted)node.classList.remove('is-drop-target','is-drag-source');
    this.highlighted.clear();
  }
  clear(){this.finishDrag();this.state.selected=null;this.nodes=[];this.overlay.replaceChildren();}
  syncSelection(){
    const selected=this.state.selectedIndex(this.getEntries());
    if(selected<0)this.state.selected=null;
    for(const {index,row,surface,tools,filled} of this.nodes){
      const active=filled&&index===selected;
      row.classList.toggle('is-selected',active);
      if(filled)surface.setAttribute('aria-pressed',String(active));
      if(tools)tools.hidden=!active;
    }
  }
  bindDrag(node,index,{source=true,target=true}={}){
    const internal=event=>this.state.drag&&event.dataTransfer&&!Array.from(event.dataTransfer.types).includes('Files')&&Array.from(event.dataTransfer.types).includes(dragType);
    if(source){
      node.draggable=true;
      node.addEventListener('dragstart',event=>{
        // Thumbnail action buttons must keep their normal click/keyboard behavior.
        if((event.target.closest('button')&&event.target!==node)||!event.dataTransfer||!this.state.beginDrag(this.getEntries(),index,this.getVersion())){event.preventDefault();return;}
        event.stopPropagation();event.dataTransfer.setData(dragType,'move');event.dataTransfer.effectAllowed='move';
        this.overlay.parentElement.classList.add('is-image-dragging');
        const image=this.getEntries()[index].image;
        if(image&&event.dataTransfer.setDragImage){
          const ghost=document.createElement('canvas'),scale=Math.min(1,160/Math.max(image.width,image.height));
          ghost.width=Math.max(1,Math.round(image.width*scale));ghost.height=Math.max(1,Math.round(image.height*scale));
          ghost.getContext('2d').drawImage(image,0,0,ghost.width,ghost.height);this.ghost=ghost;
          event.dataTransfer.setDragImage(ghost,ghost.width/2,Math.min(24,ghost.height/2));
        }
        node.classList.add('is-drag-source');this.highlighted.add(node);this.syncSelection();
      });
      node.addEventListener('dragend',()=>this.finishDrag());
    }
    if(target){
      node.addEventListener('dragover',event=>{
        if(!internal(event))return;
        event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';
        if(index!==this.state.drag.from&&this.state.drag.version===this.getVersion()){
          node.classList.add('is-drop-target');this.highlighted.add(node);
        }
      });
      node.addEventListener('dragleave',event=>{if(!node.contains(event.relatedTarget)){node.classList.remove('is-drop-target');this.highlighted.delete(node);}});
      node.addEventListener('drop',event=>{
        if(!internal(event))return;
        event.preventDefault();event.stopPropagation();
        const move=this.state.takeDrop(this.getEntries(),index,this.getVersion(),this.getLayout()?.cells.length??0);
        this.finishDrag();if(move)this.onMove(move.from,move.to);
      });
    }
  }
  render(layout){
    this.finishDrag();this.nodes=[];
    const entries=this.getEntries(),fragment=document.createDocumentFragment();
    layout.cells.forEach((cell,index)=>{
      const filled=Boolean(entries[index]),row=document.createElement('div');row.className='merge-cell';row.dataset.cellIndex=index;
      Object.assign(row.style,{left:`${cell.x/layout.width*100}%`,top:`${cell.y/layout.height*100}%`,width:`${cell.width/layout.width*100}%`,height:`${cell.height/layout.height*100}%`});
      const surface=document.createElement('button');surface.type='button';surface.className='merge-cell-select';
      surface.setAttribute('aria-label',this.message(filled?'selectImage':'add',{index:index+1}));
      if(filled){surface.title=this.message('dragImage',{index:index+1});surface.setAttribute('aria-describedby','merge-edit-help');}
      surface.addEventListener('click',event=>{
        if(this.pointer.consumeClick(event))return;
        if(filled){this.state.select(this.getEntries(),index);this.syncSelection();}else this.onReplace(index);
      });
      surface.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();this.state.selected=null;this.syncSelection();}
        if(filled&&(event.key==='Delete'||event.key==='Backspace')){event.preventDefault();this.onRemove(index);}
      });
      row.append(surface);let tools=null;
      if(filled){
        tools=document.createElement('div');tools.className='merge-cell-tools';tools.hidden=true;
        const actions=document.createElement('div');actions.className='merge-cell-actions';tools.append(actions);
        for(const [key,symbol,handler] of [['remove','×',this.onRemove],['replace','↻',this.onReplace]]){
          const button=document.createElement('button');button.type='button';button.className=`merge-preview-${key}`;button.textContent=symbol;
          button.setAttribute('aria-label',this.message(key,{index:index+1}));button.title=this.message(key,{index:index+1});
          button.addEventListener('click',event=>{event.stopPropagation();handler(index);});actions.append(button);
        }
        row.append(tools);this.pointer.bind(surface,index);
      }
      this.bindDrag(row,index,{source:false});
      this.nodes.push({index,row,surface,tools,filled});fragment.append(row);
    });
    this.overlay.replaceChildren(fragment);this.syncSelection();
  }
}
