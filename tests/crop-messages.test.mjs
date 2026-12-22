import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

const languages=['en','zh-CN','ja','ko','zh-TW','es','fr','de','pt','ru','th'];
const keys=['mode','modeHint','help','ratio','free','original','precise','x','y','width','height','reset','cancel','apply','download','move','resize','summary','applied','restore','cutsReset','invalid','ratioTooSmall','downloaded','faqQuestion','faqAnswer','editing','selection','feature','handleNw','handleN','handleNe','handleE','handleSe','handleS','handleSw','handleW'];
const values={width:301,height:602,format:'PNG',handle:'HANDLE'};
const modulePath=new URL('../public/crop-messages.mjs',import.meta.url);

test('crop catalog works without browser globals and rejects unknown catalog keys',async()=>{
  assert.ok(existsSync(modulePath),'crop-messages.mjs must supply localized rectangular crop UI');
  const {cropMessage}=await import(modulePath);
  assert.equal(cropMessage('zh-CN','mode'),'裁剪');
  assert.throws(()=>cropMessage('unknown','mode'),/Unsupported crop language/);
  assert.throws(()=>cropMessage('en','toString'),/Unknown crop message/);
});

test('all eleven crop catalogs translate every control, status and handle direction',async()=>{
  assert.ok(existsSync(modulePath),'crop message catalog must exist');
  const {cropMessage}=await import(modulePath);
  for(const lang of languages){
    for(const key of keys){
      const message=cropMessage(lang,key,values);
      assert.equal(typeof message,'string',`${lang}: ${key}`);
      assert.ok(message.trim(),`${lang}: ${key}`);
      assert.doesNotMatch(message,/\{\w+\}/,`${lang}: ${key} has unresolved parameters`);
      assert.doesNotMatch(message,/undefined|Missing .*translation/,`${lang}: ${key}`);
      if(lang!=='en')assert.notEqual(message,cropMessage('en',key,values),`${lang}: ${key} must be translated`);
    }
    for(const key of ['summary','applied','editing']){
      const message=cropMessage(lang,key,values);
      for(const number of ['301','602'])assert.ok(message.includes(number),`${lang}: ${key} preserves ${number}`);
    }
    assert.ok(cropMessage(lang,'download',values).includes('PNG'));
    assert.ok(cropMessage(lang,'resize',values).includes('HANDLE'));
  }
});

test('crop interpolation rejects missing values and returns plain text for escaping by consumers',async()=>{
  assert.ok(existsSync(modulePath),'crop message catalog must exist');
  const {cropMessage}=await import(modulePath);
  for(const [key,required] of [['summary','width'],['applied','width'],['editing','width'],['download','format'],['resize','handle']]){
    assert.throws(()=>cropMessage('en',key),new RegExp(`Missing crop message value: ${required}`));
  }
  assert.throws(()=>cropMessage('en','summary',{width:0,height:null}),/Missing crop message value: height/);
  assert.ok(cropMessage('en','resize',{handle:'<handle>'}).includes('<handle>'));
});
