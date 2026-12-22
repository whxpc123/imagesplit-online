import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

const languages=['en','zh-CN','ja','ko','zh-TW','es','fr','de','pt','ru','th'];
const keys=['mode','complete','crop','triangle','jigsaw','circle','heart','star','hexagon','pieceSummary','completeHint','cropHint','jpgHint','jpgReassemblyHint','downloadLabel','unsupported','invalidSettings','tooMany','tooSmall','jigsawMinimum','feedback','groupLabel','presetLabel'];
const values={cells:6,count:12,index:7,shape:'CIRCLE',width:301,height:602,min:24};
const modulePath=new URL('../public/shape-messages.mjs',import.meta.url);

test('shape catalog is available independently of browser globals',async()=>{
  assert.ok(existsSync(modulePath),'shape-messages.mjs must supply the new localized UI');
  const {shapeMessage}=await import(modulePath);
  assert.equal(shapeMessage('zh-CN','circle'),'圆形');
  assert.match(shapeMessage('en','pieceSummary',{cells:6,count:12}),/6.*12/);
  assert.throws(()=>shapeMessage('en','unknown-key'),/Unknown shape message/);
});

test('every language has complete UI, status and accessible download labels',async()=>{
  assert.ok(existsSync(modulePath),'shape message catalog must exist');
  const {shapeMessage}=await import(modulePath);
  for(const lang of languages){
    for(const key of keys){
      const text=shapeMessage(lang,key,values);
      assert.equal(typeof text,'string',`${lang}: ${key}`);
      assert.ok(text.trim(),`${lang}: ${key}`);
      assert.doesNotMatch(text,/\{\w+\}/,`${lang}: ${key} has unresolved parameters`);
      if(lang!=='en'&&!(lang==='fr'&&key==='triangle'))assert.notEqual(text,shapeMessage('en',key,values),`${lang}: ${key} must be translated`);
    }
    for(const value of ['7','CIRCLE','301','602'])assert.ok(shapeMessage(lang,'downloadLabel',values).includes(value),`${lang}: a11y preserves ${value}`);
    for(const value of ['6','12'])assert.ok(shapeMessage(lang,'pieceSummary',values).includes(value));
    assert.ok(shapeMessage(lang,'tooMany',values).includes('12'));
    assert.ok(shapeMessage(lang,'tooSmall',values).includes('24'));
  }
});

test('message interpolation rejects missing values and does not interpret values as markup',async()=>{
  assert.ok(existsSync(modulePath),'shape message catalog must exist');
  const {shapeMessage}=await import(modulePath);
  assert.throws(()=>shapeMessage('en','downloadLabel'),/Missing shape message value/);
  assert.throws(()=>shapeMessage('unknown','circle'),/Unsupported shape language/);
  assert.throws(()=>shapeMessage('en','toString'),/Unknown shape message/);
  assert.ok(shapeMessage('en','downloadLabel',{...values,shape:'<circle>'}).includes('<circle>'));
});
