import {resolveLanguage, createTranslator} from './localization.mjs';

export class RulerEditor {
  constructor({overlay, list, size, change, zh = false, lang = zh ? 'zh-CN' : 'en'}) {
    this.overlay = overlay; this.list = list; this.size = size; this.change = change;
    this.lang = resolveLanguage(lang);
    this.t = createTranslator(this.lang);
    this.lines = []; this.nodes = new Map(); this.history = []; this.serial = 0; this.drag = null;
    this.move = event => {
      if (!this.drag || this.drag.pointer !== event.pointerId) return;
      const line = this.lines.find(x => x.id === this.drag.id);
      if (!line) return;
      const rect = this.overlay.getBoundingClientRect(), size = this.size();
      const position = line.axis === 'x' ? (event.clientX - rect.left) / rect.width * size.width : (event.clientY - rect.top) / rect.height * size.height;
      this.set(line, Math.round(position), false);
    };
    this.end = event => { if (this.drag?.pointer === event.pointerId) { this.move(event); this.drag = null; } };
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.end);
    window.addEventListener('pointercancel', () => { this.drag = null; });
  }
  checkpoint() { this.history.push(this.lines.map(x => ({...x}))); if (this.history.length > 25) this.history.shift(); }
  get cuts() { return { xCuts: this.lines.filter(x => x.axis === 'x').map(x => x.position), yCuts: this.lines.filter(x => x.axis === 'y').map(x => x.position) }; }
  clear(notify = true) { if (notify) this.checkpoint(); this.lines = []; this.drag = null; this.render(); if (notify) this.change(); else this.history = []; }
  undo() { if (this.history.length) { this.lines = this.history.pop(); this.drag = null; this.render(); this.change(); } }
  canAdd(axis) {
    const edge = axis === 'x' ? this.size().width : this.size().height;
    return this.lines.filter(line => line.axis === axis).length < Math.min(19, edge - 1);
  }
  add(axis) {
    if (!this.canAdd(axis)) return;
    const edge = axis === 'x' ? this.size().width : this.size().height;
    const cuts = [0, ...this.lines.filter(x => x.axis === axis).map(x => x.position).sort((a,b) => a-b), edge];
    let start = 0, length = 0;
    for (let i=1;i<cuts.length;i++) if (cuts[i]-cuts[i-1] > length) {start=cuts[i-1];length=cuts[i]-cuts[i-1];}
    if (length < 2) return;
    this.checkpoint(); this.lines.push({id:++this.serial, axis, position:start+Math.floor(length/2)}); this.render(); this.change();
  }
  remove(id) { this.checkpoint(); this.lines = this.lines.filter(x => x.id !== id); this.render(); this.change(); }
  set(line, value, save = true) {
    const edge = line.axis === 'x' ? this.size().width : this.size().height;
    if (!Number.isInteger(value)) return false;
    value = Math.max(1, Math.min(edge-1,value));
    if (this.lines.some(x=>x.id !== line.id && x.axis === line.axis && x.position === value)) return false;
    if (value !== line.position) { if (save) this.checkpoint(); line.position=value; this.render(); this.change(); }
    return true;
  }
  render() {
    const size = this.size();
    for (const [id, node] of this.nodes) if (!this.lines.some(x => x.id === id)) { node.line.remove(); node.row.remove(); this.nodes.delete(id); }
    for (const item of this.lines) {
      let node = this.nodes.get(item.id);
      const title = item.axis === 'x' ? this.t('Vertical cut','竖向切线','縦の分割線','세로 분할선') : this.t('Horizontal cut','横向切线','横の分割線','가로 분할선');
      if (!node) {
        const line = document.createElement('button'); line.type='button'; line.className=`ruler ruler-${item.axis}`;
        line.setAttribute('role','slider'); line.setAttribute('aria-orientation',item.axis === 'x' ? 'horizontal' : 'vertical');
        const badge = document.createElement('span'); line.append(badge);
        const row = document.createElement('div'); row.className='ruler-coordinate';
        const label = document.createElement('label'); label.textContent=title; label.htmlFor=`cut-${item.id}`;
        const input = document.createElement('input'); input.type='number'; input.id=`cut-${item.id}`; input.min=1; input.step=1;
        input.setAttribute('aria-label',`${title} ${item.id} (px)`);
        const remove = document.createElement('button'); remove.type='button'; remove.textContent='×'; remove.setAttribute('aria-label',this.t(`Remove ${title} ${item.id}`,`删除 ${title} ${item.id}`,`${title} ${item.id} を削除`,`${title} ${item.id} 삭제`));
        row.append(label,input,remove);
        const current = () => this.lines.find(x=>x.id===item.id);
        input.addEventListener('change',()=>{ const found=current(); if (found) { const valid=this.set(found,+input.value); input.setCustomValidity(valid?'':this.t('Use a different whole-pixel coordinate','切线坐标须为不同整数','分割線の位置を重複しない整数で指定してください','분할선 위치에 중복되지 않는 정수를 입력해 주세요')); input.reportValidity(); input.value=found.position; } });
        input.addEventListener('input',()=>input.setCustomValidity(''));
        remove.addEventListener('click',()=>this.remove(item.id));
        line.addEventListener('pointerdown', event => { event.preventDefault(); line.focus(); this.checkpoint(); this.drag={id:item.id,pointer:event.pointerId}; });
        line.addEventListener('keydown', event=>{
          if (event.key==='Delete' || event.key==='Backspace') {event.preventDefault();this.remove(item.id);return;}
          const negative=item.axis==='x'?'ArrowLeft':'ArrowUp', positive=item.axis==='x'?'ArrowRight':'ArrowDown';
          if (event.key !== negative && event.key !== positive) return;
          event.preventDefault(); const found=current(); if(found) this.set(found,found.position+(event.key===negative?-1:1)*(event.shiftKey?10:1));
        });
        this.overlay.append(line); this.list.append(row); node={line,row,input,badge}; this.nodes.set(item.id,node);
      }
      const edge=item.axis==='x'?size.width:size.height;
      node.line.style[item.axis==='x'?'left':'top']=`${item.position/edge*100}%`;
      node.line.setAttribute('aria-label',`${title} ${item.id}`); node.line.setAttribute('aria-valuemin','1'); node.line.setAttribute('aria-valuemax',edge-1); node.line.setAttribute('aria-valuenow',item.position);
      node.badge.textContent=`${item.position}px`; node.input.max=edge-1;
      if(document.activeElement!==node.input) node.input.value=item.position;
    }
  }
}
