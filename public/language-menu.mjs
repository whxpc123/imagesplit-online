// Native details/summary remains usable when JavaScript is unavailable.
const picker=document.querySelector('.language-picker');
if(picker){
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!picker.open)return;
    picker.open=false;
    picker.querySelector('summary').focus();
    event.preventDefault();
  });
  document.addEventListener('pointerdown',event=>{
    if(picker.open&&!picker.contains(event.target))picker.open=false;
  });
  document.addEventListener('focusin',event=>{
    if(picker.open&&!picker.contains(event.target))picker.open=false;
  });
}
