import {LIMITS} from './core.mjs';

function fail(code, message) {
  const error=new Error(message);error.code=code;throw error;
}
function closeEntries(entries) {
  for(const image of new Set(entries.filter(Boolean).map(entry=>entry.image)))image.close?.();
}

/** Transactional, memory-only inputs. A failed or obsolete batch never replaces accepted work. */
export class MergeInputSession {
  constructor({decode}) {
    this.decode=decode;this.entries=[];this.pending=false;this.epoch=0;
  }
  cancelPending() {this.epoch++;this.pending=false;}
  clear() {this.cancelPending();closeEntries(this.entries);this.entries=[];}
  compact() {
    const compacted=this.entries.filter(Boolean);
    if(compacted.length!==this.entries.length){this.cancelPending();this.entries=compacted;}
  }
  remove(index,{compact=false}={}) {
    if(!Number.isInteger(index)||!this.entries[index])return;
    this.cancelPending();this.entries[index].image.close?.();this.entries[index]=null;
    if(compact)this.entries=this.entries.filter(Boolean);
    while(this.entries.length&&!this.entries.at(-1))this.entries.pop();
  }
  move(from,to,{compact=false}={}) {
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||!this.entries[from]||to<0||to>=(compact?this.entries.length:100)||from===to)return;
    this.cancelPending();
    if(compact){const [entry]=this.entries.splice(from,1);this.entries.splice(to,0,entry);}
    else {
      const source=this.entries[from],target=this.entries[to];
      const hasSource=from in this.entries,hasTarget=to in this.entries;
      if(hasTarget)this.entries[from]=target;else delete this.entries[from];
      if(hasSource)this.entries[to]=source;else delete this.entries[to];
    }
  }
  async accept(files,{cell=null,validate=()=>{}}={}) {
    files=Array.from(files);
    if(!files.length)return {accepted:false,stale:false,count:0};
    const ticket=++this.epoch;this.pending=true;const decoded=[];
    let committed=false;
    try {
      const count=this.entries.filter(Boolean).length;
      if(files.length>100||(cell===null&&count+files.length>100))fail('count','Use up to 100 images');
      if(cell!==null&&(!Number.isInteger(cell)||cell<0||cell>=100||files.length!==1))fail('count','Choose one image for this cell');
      let pixels=this.entries.reduce((sum,entry,index)=>sum+(entry&&index!==cell?entry.image.width*entry.image.height:0),0);
      for(const file of files) {
        const image=await this.decode(file);decoded.push({image,name:file.name});
        if(ticket!==this.epoch)return {accepted:false,stale:true,count:0};
        if(!Number.isInteger(image.width)||!Number.isInteger(image.height)||image.width<1||image.height<1||image.width>LIMITS.edge||image.height>LIMITS.edge)fail('bounds','Invalid image dimensions');
        pixels+=image.width*image.height;
        if(pixels>LIMITS.pixels)fail('pixels','Combined input exceeds 40 megapixels');
      }
      const candidate=this.entries.slice();
      if(cell!==null)candidate[cell]=decoded[0];
      else for(const entry of decoded) {
        const vacancy=candidate.findIndex(item=>!item);
        if(vacancy<0)candidate.push(entry);else candidate[vacancy]=entry;
      }
      validate(candidate);
      if(ticket!==this.epoch)return {accepted:false,stale:true,count:0};
      const replaced=cell!==null?this.entries[cell]:null;
      this.entries=candidate;committed=true;replaced?.image.close?.();
      return {accepted:true,stale:false,count:decoded.length};
    } catch(error) {
      if(ticket!==this.epoch)return {accepted:false,stale:true,count:0};
      throw error;
    } finally {
      if(!committed)closeEntries(decoded);
      if(ticket===this.epoch)this.pending=false;
    }
  }
}
