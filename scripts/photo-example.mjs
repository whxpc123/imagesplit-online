// Use small, same-origin previews. Full-resolution pixels are decoded on demand.
const subjects = {
  en:['Cabin on an alpine lake','Snowy peaks','Sunset over a valley'],
  'zh-CN':['高山湖畔的木屋','雪山与松林','日落时的山谷'],
  'zh-TW':['高山湖畔的小木屋','雪山與松林','日落時的山谷'],
  ja:['山の湖畔に建つ小屋','雪山と森','夕暮れの谷'],
  ko:['산속 호숫가의 오두막','눈 덮인 산과 숲','노을이 지는 계곡'],
  es:['Cabaña junto a un lago alpino','Picos nevados','Atardecer en el valle'],
  fr:['Chalet au bord d’un lac alpin','Sommets enneigés','Coucher de soleil sur la vallée'],
  de:['Hütte am Bergsee','Schneebedeckte Gipfel','Sonnenuntergang im Tal'],
  pt:['Cabana à beira de um lago alpino','Picos nevados','Pôr do sol no vale'],
  ru:['Домик у горного озера','Заснеженные вершины','Закат над долиной'],
  th:['กระท่อมริมทะเลสาบบนภูเขา','ยอดเขาที่ปกคลุมด้วยหิมะ','พระอาทิตย์ตกเหนือหุบเขา']
};
export function photoExample(lang, prefix=''){
  const photos = prefix==='merge-' ? ['lake-preview','sample-mountain','sample-valley'] : ['lake-preview'];
  const images = photos.map((name,i)=>`<img draggable="false" src="/${name}.jpg" alt="${subjects[lang][i]}">`).join('');
  return `<button type="button" class="source-icon photo-example" id="${prefix}sample-photo" aria-labelledby="${prefix}sample">${images}</button>`;
}
