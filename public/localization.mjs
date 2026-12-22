import {runtimeLocales} from './runtime-locales.mjs';

const originalLanguages = ['en','zh-CN','ja','ko'];
const patterns = new Map();
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function templatePattern(template) {
  const names = [];
  let start = 0, expression = '^';
  for (const match of template.matchAll(/\{(\w+)\}/g)) {
    expression += escapeRegex(template.slice(start, match.index)) + '(.+?)';
    names.push(match[1]); start = match.index + match[0].length;
  }
  return {regex:new RegExp(expression + escapeRegex(template.slice(start)) + '$'), names};
}
function interpolate(template, values) {
  return template.replace(/\{(\w+)\}/g, (_,name) => {
    if (!(name in values)) throw new Error(`Missing translation parameter: ${name}`);
    return String(values[name]);
  });
}
export function resolveLanguage(language='en') {
  if (originalLanguages.includes(language) || runtimeLocales[language]) return language;
  if (language.toLowerCase() === 'zh-tw' || language.toLowerCase() === 'zh-hant') return 'zh-TW';
  if (language.startsWith('zh')) return 'zh-CN';
  const base=language.split('-')[0];
  return originalLanguages.includes(base) || runtimeLocales[base] ? base : 'en';
}
export function expandedLanguage(lang) { return Boolean(runtimeLocales[lang]); }
export function localizedMessage(lang, key, values={}) {
  const message=runtimeLocales[lang]?.[key];
  if (!message) throw new Error(`Missing ${lang} runtime translation: ${key}`);
  return interpolate(message, values);
}
export function translateRuntime(lang, english) {
  const dictionary=runtimeLocales[lang];
  if (dictionary?.[english]) return dictionary[english];
  if (!patterns.has(lang)) patterns.set(lang,Object.keys(dictionary || {}).filter(key=>key.includes('{')).map(key=>({key,...templatePattern(key)})));
  for (const {key,regex,names} of patterns.get(lang)) {
    const match=regex.exec(english);
    if(match) return localizedMessage(lang,key,Object.fromEntries(names.map((name,i)=>[name,match[i+1]])));
  }
  throw new Error(`Missing ${lang} runtime translation: ${english}`);
}
export function createTranslator(lang) {
  return (en,cn,ja,ko) => expandedLanguage(lang) ? translateRuntime(lang,en) : ({en,'zh-CN':cn,ja,ko})[lang];
}
export function isLocalizedMessage(lang, message) {
  return Object.values(runtimeLocales[lang] || {}).some(value=>value===message || (value.includes('{') && templatePattern(value).regex.test(message)));
}
