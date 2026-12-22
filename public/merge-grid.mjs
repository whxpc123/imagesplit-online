/** Fit all fixed-layout slots while preserving a valid manually chosen grid. */
export function mergeGridFor(slots,{edited=false,rows=1,columns=1}={}){
  const fail=code=>{const error=new Error('Invalid merger grid');error.code=code;throw error;};
  if(!Number.isInteger(slots)||slots<1||slots>100)fail('count');
  if(!edited){columns=Math.ceil(Math.sqrt(slots));rows=Math.ceil(slots/columns);}
  else{
    if(!Number.isInteger(rows)||rows<1||rows>20||!Number.isInteger(columns)||columns<1||columns>20)fail('layout');
    if(Math.ceil(slots/columns)>20)columns=Math.ceil(slots/20);
    rows=Math.max(rows,Math.ceil(slots/columns));
  }
  if(rows*columns>100)fail('layout');
  return {rows,columns};
}
