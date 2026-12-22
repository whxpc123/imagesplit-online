// Trusted, browser-independent shape copy shared by the static builder and UI.
// Keep each catalog complete: a missing translation must fail before publication.
const catalogs = {
  en: {
    mode:'Shape split', complete:'Complete split', crop:'Shape crop',
    triangle:'Triangle', jigsaw:'Jigsaw', circle:'Circle', heart:'Heart', star:'Star', hexagon:'Hexagon',
    groupLabel:'Content behavior', presetLabel:'Shape preset',
    pieceSummary:'{cells} cells, {count} pieces in total',
    completeHint:'Complete split: triangles and jigsaw pieces preserve the whole image and fit back together. The main preview is a layout reference; thumbnails show the exported pieces.',
    cropHint:'Shape crop: circles, hearts, stars and hexagons keep a centered, fixed-proportion shape in each cell without stretching. Content outside each shape is discarded.',
    jpgHint:'JPG does not support transparency. The area outside each shape is saved as white.',
    jpgReassemblyHint:'For reassembly, use PNG or WebP to retain transparent edges.',
    downloadLabel:'Download piece {index}, {shape}, {width} by {height} pixels',
    unsupported:'Shape splitting is unavailable in this browser. Try an updated browser or another split mode.',
    invalidSettings:'Check the image size, shape preset, rows and columns before splitting.',
    tooMany:'This layout creates {count} pieces. Reduce the grid to stay within 400 pieces.',
    tooSmall:'Each base cell must be at least {min} × {min} pixels for this shape.',
    jigsawMinimum:'Jigsaw splitting needs at least two base cells. Increase the rows or columns.',
    feedback:'Feedback & suggestions'
  },
  'zh-CN': {
    mode:'形状分割', complete:'完整分割', crop:'形状裁切',
    triangle:'三角形', jigsaw:'拼图块', circle:'圆形', heart:'心形', star:'星形', hexagon:'六边形',
    groupLabel:'内容处理方式', presetLabel:'形状预设',
    pieceSummary:'{cells} 格，共 {count} 片',
    completeHint:'完整分割：三角形和拼图块保留整张图片，可重新拼合。主图预览用于布局参考，缩略图显示实际导出的切片。',
    cropHint:'形状裁切：圆形、心形、星形和六边形在每格居中，保持固定比例，不拉伸。形状之外的内容会被舍弃。',
    jpgHint:'JPG 不支持透明背景，形状外将保存为白色。',
    jpgReassemblyHint:'重新拼合建议使用 PNG 或 WebP，以保留透明边缘。',
    downloadLabel:'下载第 {index} 片，{shape}，{width} × {height} 像素',
    unsupported:'当前浏览器不支持形状分割，请升级浏览器或选择其他分割方式。',
    invalidSettings:'请检查图片尺寸、形状预设、行数和列数。',
    tooMany:'当前布局会生成 {count} 片，请减少行列数，最多支持 400 片。',
    tooSmall:'此形状要求每个基础网格至少为 {min} × {min} 像素。',
    jigsawMinimum:'拼图块至少需要两格，请增加行数或列数。',
    feedback:'反馈与建议'
  },
  ja: {
    mode:'図形で分割', complete:'全体を分割', crop:'図形で切り抜き',
    triangle:'三角形', jigsaw:'ジグソー', circle:'円形', heart:'ハート', star:'星形', hexagon:'六角形',
    groupLabel:'画像の残し方', presetLabel:'図形の種類',
    pieceSummary:'{cells} マス、合計 {count} ピース',
    completeHint:'全体を分割：三角形とジグソーは画像全体を残し、元の配置に戻せます。メインプレビューは配置の参考で、サムネイルに実際の保存画像を表示します。',
    cropHint:'図形で切り抜き：円、ハート、星、六角形を各マスの中央に固定比率で配置し、引き伸ばしません。図形の外側は削除されます。',
    jpgHint:'JPG は透明部分に対応していません。図形の外側は白色で保存されます。',
    jpgReassemblyHint:'再配置する場合は、透明な縁を保持する PNG または WebP をおすすめします。',
    downloadLabel:'ピース {index}、{shape}、{width} × {height} ピクセルをダウンロード',
    unsupported:'このブラウザでは図形分割を利用できません。最新のブラウザか別の分割方法をお試しください。',
    invalidSettings:'画像サイズ、図形、行数と列数を確認してください。',
    tooMany:'この配置では {count} ピースになります。400 ピース以下になるよう行数や列数を減らしてください。',
    tooSmall:'この図形には各マスが最低 {min} × {min} ピクセル必要です。',
    jigsawMinimum:'ジグソーには最低 2 マス必要です。行数または列数を増やしてください。',
    feedback:'ご意見・ご提案'
  },
  ko: {
    mode:'도형 분할', complete:'전체 분할', crop:'도형 자르기',
    triangle:'삼각형', jigsaw:'퍼즐 조각', circle:'원형', heart:'하트', star:'별', hexagon:'육각형',
    groupLabel:'내용 처리 방식', presetLabel:'도형 선택',
    pieceSummary:'{cells}칸, 총 {count}조각',
    completeHint:'전체 분할: 삼각형과 퍼즐 조각은 이미지 전체를 보존하며 다시 맞출 수 있습니다. 큰 미리보기는 배치 참고용이고 썸네일은 실제 저장할 조각을 보여 줍니다.',
    cropHint:'도형 자르기: 원, 하트, 별, 육각형을 각 칸 중앙에 고정 비율로 배치하며 늘리지 않습니다. 도형 밖의 내용은 제거됩니다.',
    jpgHint:'JPG는 투명 배경을 지원하지 않습니다. 도형 밖 영역은 흰색으로 저장됩니다.',
    jpgReassemblyHint:'다시 맞추려면 투명 가장자리를 보존하는 PNG 또는 WebP를 사용하세요.',
    downloadLabel:'{index}번 조각 다운로드, {shape}, {width} × {height}픽셀',
    unsupported:'이 브라우저에서는 도형 분할을 사용할 수 없습니다. 최신 브라우저나 다른 분할 방식을 사용하세요.',
    invalidSettings:'이미지 크기, 도형, 행과 열 수를 확인하세요.',
    tooMany:'현재 배치는 {count}조각을 만듭니다. 400조각 이하가 되도록 행과 열 수를 줄이세요.',
    tooSmall:'이 도형은 각 기본 칸이 최소 {min} × {min}픽셀이어야 합니다.',
    jigsawMinimum:'퍼즐 분할에는 최소 두 칸이 필요합니다. 행이나 열 수를 늘리세요.',
    feedback:'의견 및 제안'
  },
  'zh-TW': {
    mode:'形狀分割', complete:'完整分割', crop:'形狀裁切',
    triangle:'三角形', jigsaw:'拼圖塊', circle:'圓形', heart:'心形', star:'星形', hexagon:'六邊形',
    groupLabel:'內容處理方式', presetLabel:'形狀預設',
    pieceSummary:'{cells} 格，共 {count} 片',
    completeHint:'完整分割：三角形和拼圖塊保留整張圖片，可重新拼合。主圖預覽用於版面參考，縮圖顯示實際匯出的切片。',
    cropHint:'形狀裁切：圓形、心形、星形和六邊形在每格置中，保持固定比例，不拉伸。形狀之外的內容會被捨棄。',
    jpgHint:'JPG 不支援透明背景，形狀外將儲存為白色。',
    jpgReassemblyHint:'重新拼合建議使用 PNG 或 WebP，以保留透明邊緣。',
    downloadLabel:'下載第 {index} 片，{shape}，{width} × {height} 像素',
    unsupported:'目前瀏覽器不支援形狀分割，請更新瀏覽器或選擇其他分割方式。',
    invalidSettings:'請檢查圖片尺寸、形狀預設、列數和欄數。',
    tooMany:'目前版面會產生 {count} 片，請減少列數或欄數，最多支援 400 片。',
    tooSmall:'此形狀要求每個基礎網格至少為 {min} × {min} 像素。',
    jigsawMinimum:'拼圖塊至少需要兩格，請增加列數或欄數。',
    feedback:'意見與建議'
  },
  es: {
    mode:'Dividir en formas', complete:'División completa', crop:'Recorte con formas',
    triangle:'Triángulo', jigsaw:'Rompecabezas', circle:'Círculo', heart:'Corazón', star:'Estrella', hexagon:'Hexágono',
    groupLabel:'Tratamiento del contenido', presetLabel:'Forma predefinida',
    pieceSummary:'{cells} celdas, {count} piezas en total',
    completeHint:'División completa: los triángulos y las piezas de rompecabezas conservan toda la imagen y se pueden recomponer. La vista principal sirve de referencia; las miniaturas muestran las piezas exportadas.',
    cropHint:'Recorte con formas: círculos, corazones, estrellas y hexágonos se centran en cada celda con proporción fija, sin estirar. Se descarta el contenido fuera de cada forma.',
    jpgHint:'JPG no admite transparencia. El área exterior de cada forma se guarda en blanco.',
    jpgReassemblyHint:'Para recomponer la imagen, usa PNG o WebP y conserva los bordes transparentes.',
    downloadLabel:'Descargar pieza {index}, {shape}, {width} por {height} píxeles',
    unsupported:'Este navegador no permite dividir en formas. Prueba un navegador actualizado u otro modo de división.',
    invalidSettings:'Comprueba el tamaño de la imagen, la forma, las filas y las columnas.',
    tooMany:'Esta distribución genera {count} piezas. Reduce la cuadrícula para no superar las 400 piezas.',
    tooSmall:'Cada celda debe medir al menos {min} × {min} píxeles para esta forma.',
    jigsawMinimum:'El rompecabezas necesita al menos dos celdas. Aumenta las filas o las columnas.',
    feedback:'Comentarios y sugerencias'
  },
  fr: {
    mode:'Découpe en formes', complete:'Découpage complet', crop:'Recadrage en formes',
    triangle:'Triangle', jigsaw:'Puzzle', circle:'Cercle', heart:'Cœur', star:'Étoile', hexagon:'Hexagone',
    groupLabel:'Traitement du contenu', presetLabel:'Forme prédéfinie',
    pieceSummary:'{cells} cases, {count} pièces au total',
    completeHint:'Découpage complet : les triangles et les pièces de puzzle conservent toute l’image et peuvent être réassemblés. L’aperçu principal indique la disposition ; les vignettes montrent les pièces exportées.',
    cropHint:'Recadrage en formes : les cercles, cœurs, étoiles et hexagones sont centrés dans chaque case, à proportions fixes et sans étirement. Le contenu hors des formes est supprimé.',
    jpgHint:'Le JPG ne prend pas en charge la transparence. L’extérieur de chaque forme est enregistré en blanc.',
    jpgReassemblyHint:'Pour le réassemblage, utilisez PNG ou WebP afin de conserver les contours transparents.',
    downloadLabel:'Télécharger la pièce {index}, {shape}, {width} par {height} pixels',
    unsupported:'Le découpage en formes est indisponible dans ce navigateur. Essayez un navigateur à jour ou un autre mode.',
    invalidSettings:'Vérifiez les dimensions de l’image, la forme, les lignes et les colonnes.',
    tooMany:'Cette disposition produit {count} pièces. Réduisez la grille pour rester sous la limite de 400 pièces.',
    tooSmall:'Chaque case doit mesurer au moins {min} × {min} pixels pour cette forme.',
    jigsawMinimum:'Le puzzle nécessite au moins deux cases. Augmentez le nombre de lignes ou de colonnes.',
    feedback:'Avis et suggestions'
  },
  de: {
    mode:'Formteilung', complete:'Vollständige Teilung', crop:'Formzuschnitt',
    triangle:'Dreieck', jigsaw:'Puzzleteil', circle:'Kreis', heart:'Herz', star:'Stern', hexagon:'Sechseck',
    groupLabel:'Umgang mit Bildinhalt', presetLabel:'Formvorlage',
    pieceSummary:'{cells} Zellen, insgesamt {count} Teile',
    completeHint:'Vollständige Teilung: Dreiecke und Puzzleteile erhalten das ganze Bild und lassen sich wieder zusammensetzen. Die Hauptvorschau zeigt die Anordnung; Miniaturen zeigen die exportierten Teile.',
    cropHint:'Formzuschnitt: Kreise, Herzen, Sterne und Sechsecke werden mit festen Proportionen in jeder Zelle zentriert und nicht gestreckt. Inhalte außerhalb der Formen werden entfernt.',
    jpgHint:'JPG unterstützt keine Transparenz. Der Bereich außerhalb jeder Form wird weiß gespeichert.',
    jpgReassemblyHint:'Verwenden Sie zum Zusammensetzen PNG oder WebP, um transparente Ränder zu erhalten.',
    downloadLabel:'Teil {index} herunterladen, {shape}, {width} mal {height} Pixel',
    unsupported:'Formteilung ist in diesem Browser nicht verfügbar. Versuchen Sie einen aktuellen Browser oder einen anderen Teilungsmodus.',
    invalidSettings:'Prüfen Sie Bildgröße, Formvorlage, Zeilen und Spalten.',
    tooMany:'Diese Anordnung erzeugt {count} Teile. Verkleinern Sie das Raster auf höchstens 400 Teile.',
    tooSmall:'Für diese Form muss jede Grundzelle mindestens {min} × {min} Pixel groß sein.',
    jigsawMinimum:'Ein Puzzle benötigt mindestens zwei Grundzellen. Erhöhen Sie die Zeilen- oder Spaltenzahl.',
    feedback:'Feedback und Vorschläge'
  },
  pt: {
    mode:'Divisão em formas', complete:'Divisão completa', crop:'Recorte em formas',
    triangle:'Triângulo', jigsaw:'Quebra-cabeça', circle:'Círculo', heart:'Coração', star:'Estrela', hexagon:'Hexágono',
    groupLabel:'Tratamento do conteúdo', presetLabel:'Forma predefinida',
    pieceSummary:'{cells} células, {count} peças no total',
    completeHint:'Divisão completa: triângulos e peças de quebra-cabeça preservam toda a imagem e podem ser remontados. A prévia principal indica a disposição; as miniaturas mostram as peças exportadas.',
    cropHint:'Recorte em formas: círculos, corações, estrelas e hexágonos ficam centralizados em cada célula com proporção fixa, sem esticar. O conteúdo fora de cada forma é descartado.',
    jpgHint:'JPG não suporta transparência. A área fora de cada forma é salva em branco.',
    jpgReassemblyHint:'Para remontar a imagem, use PNG ou WebP e mantenha as bordas transparentes.',
    downloadLabel:'Baixar peça {index}, {shape}, {width} por {height} pixels',
    unsupported:'A divisão em formas não está disponível neste navegador. Tente um navegador atualizado ou outro modo de divisão.',
    invalidSettings:'Confira o tamanho da imagem, a forma, as linhas e as colunas.',
    tooMany:'Este layout gera {count} peças. Reduza a grade para respeitar o limite de 400 peças.',
    tooSmall:'Cada célula deve ter pelo menos {min} × {min} pixels para esta forma.',
    jigsawMinimum:'O quebra-cabeça precisa de pelo menos duas células. Aumente as linhas ou as colunas.',
    feedback:'Comentários e sugestões'
  },
  ru: {
    mode:'Разделение по форме', complete:'Полное разделение', crop:'Обрезка по форме',
    triangle:'Треугольник', jigsaw:'Пазл', circle:'Круг', heart:'Сердце', star:'Звезда', hexagon:'Шестиугольник',
    groupLabel:'Обработка содержимого', presetLabel:'Готовая форма',
    pieceSummary:'Ячеек: {cells}, всего частей: {count}',
    completeHint:'Полное разделение: треугольники и детали пазла сохраняют всё изображение и складываются обратно. Основной просмотр показывает расположение; миниатюры показывают экспортируемые части.',
    cropHint:'Обрезка по форме: круги, сердца, звёзды и шестиугольники располагаются по центру ячеек с фиксированными пропорциями без растяжения. Всё за пределами формы удаляется.',
    jpgHint:'JPG не поддерживает прозрачность. Область за пределами каждой формы сохраняется белой.',
    jpgReassemblyHint:'Для сборки используйте PNG или WebP, чтобы сохранить прозрачные края.',
    downloadLabel:'Скачать часть {index}, {shape}, {width} на {height} пикселей',
    unsupported:'Этот браузер не поддерживает разделение по форме. Обновите браузер или выберите другой режим.',
    invalidSettings:'Проверьте размер изображения, форму, число строк и столбцов.',
    tooMany:'При таком расположении получается частей: {count}. Уменьшите сетку до 400 частей или меньше.',
    tooSmall:'Для этой формы каждая ячейка должна быть не меньше {min} × {min} пикселей.',
    jigsawMinimum:'Для пазла нужны хотя бы две ячейки. Увеличьте число строк или столбцов.',
    feedback:'Отзывы и предложения'
  },
  th: {
    mode:'แบ่งภาพตามรูปทรง', complete:'แบ่งภาพครบทั้งหมด', crop:'ครอบตัดตามรูปทรง',
    triangle:'สามเหลี่ยม', jigsaw:'จิ๊กซอว์', circle:'วงกลม', heart:'หัวใจ', star:'ดาว', hexagon:'หกเหลี่ยม',
    groupLabel:'วิธีจัดการเนื้อหาภาพ', presetLabel:'รูปทรงสำเร็จรูป',
    pieceSummary:'{cells} ช่อง รวม {count} ชิ้น',
    completeHint:'แบ่งภาพครบทั้งหมด: สามเหลี่ยมและจิ๊กซอว์เก็บภาพไว้ทั้งหมดและนำกลับมาต่อได้ ภาพตัวอย่างหลักแสดงการจัดวาง ส่วนภาพย่อแสดงชิ้นงานที่จะส่งออกจริง',
    cropHint:'ครอบตัดตามรูปทรง: วงกลม หัวใจ ดาว และหกเหลี่ยมอยู่กลางแต่ละช่องด้วยสัดส่วนคงที่โดยไม่ยืดภาพ เนื้อหานอกรูปทรงจะถูกตัดทิ้ง',
    jpgHint:'JPG ไม่รองรับพื้นหลังโปร่งใส พื้นที่นอกรูปทรงจะถูกบันทึกเป็นสีขาว',
    jpgReassemblyHint:'หากต้องการนำกลับมาต่อ ให้ใช้ PNG หรือ WebP เพื่อเก็บขอบโปร่งใสไว้',
    downloadLabel:'ดาวน์โหลดชิ้นที่ {index} รูป{shape} ขนาด {width} × {height} พิกเซล',
    unsupported:'เบราว์เซอร์นี้ไม่รองรับการแบ่งภาพตามรูปทรง โปรดใช้เบราว์เซอร์รุ่นใหม่หรือเลือกโหมดอื่น',
    invalidSettings:'โปรดตรวจสอบขนาดภาพ รูปทรง จำนวนแถวและคอลัมน์',
    tooMany:'การจัดวางนี้สร้าง {count} ชิ้น โปรดลดจำนวนช่องให้ไม่เกิน 400 ชิ้น',
    tooSmall:'รูปทรงนี้ต้องใช้ช่องพื้นฐานขนาดอย่างน้อย {min} × {min} พิกเซล',
    jigsawMinimum:'จิ๊กซอว์ต้องมีอย่างน้อยสองช่อง โปรดเพิ่มจำนวนแถวหรือคอลัมน์',
    feedback:'ความคิดเห็นและข้อเสนอแนะ'
  }
};

const keys=Object.keys(catalogs.en);
for(const [lang,catalog] of Object.entries(catalogs)){
  if(Object.keys(catalog).length!==keys.length)throw new Error(`Incomplete shape language: ${lang}`);
  for(const key of keys){
    if(typeof catalog[key]!=='string'||!catalog[key].trim())throw new Error(`Missing ${lang} shape message: ${key}`);
    const parameters=text=>[...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort().join(',');
    if(parameters(catalog[key])!==parameters(catalogs.en[key]))throw new Error(`Invalid ${lang} shape parameters: ${key}`);
  }
}

/** Return plain text only; consumers must use textContent or HTML escaping. */
export function shapeMessage(lang,key,values={}){
  if(!Object.hasOwn(catalogs,lang))throw new Error(`Unsupported shape language: ${lang}`);
  const catalog=catalogs[lang];
  if(!Object.hasOwn(catalog,key))throw new Error(`Unknown shape message: ${key}`);
  return catalog[key].replace(/\{(\w+)\}/g,(_,parameter)=>{
    if(!Object.hasOwn(values,parameter)||values[parameter]===undefined||values[parameter]===null)throw new Error(`Missing shape message value: ${parameter}`);
    return String(values[parameter]);
  });
}
