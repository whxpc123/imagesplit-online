// Shared by generated pages and browser UI. Each supported language is explicit;
// missing copy or interpolation values fail rather than silently mixing languages.
const keys = 'preview settings results workbenchSections piecesSummary printSummary printGrid downloadPdf printDetails printDetailsSummary chooseSize bySheets byCentimeters measureDirection posterWidth posterHeight sheetsWide sheetsTall centimetersWide centimetersTall autoHeight autoWidth overviewHint actualSizeHint printContext printContextLink sourceDetails printDetailsHint splitContext splitContextLink'.split(' ');
const copy = {
  en: [
    'Preview', 'Settings', 'Results', 'Workbench sections',
    '{count} pieces · {format}', '{count} A4 sheets · {width} × {height} cm',
    '{columns} × {rows} (columns × rows)', 'Download {count}-page PDF',
    'Print details', 'Margin {margin} mm · Overlap {overlap} mm',
    'Choose poster size', 'By number of sheets', 'By centimeters', 'Set width or height',
    'Poster width', 'Poster height', 'Sheets across', 'Sheets tall', 'Poster width (cm)', 'Poster height (cm)',
    'Height follows the image proportions. The summary shows the total sheet count.',
    'Width follows the image proportions. The summary shows the total sheet count.',
    'Click a sheet in the overview to see its details.', 'Print at 100% / Actual size.',
    'Making a large poster? Create an A4 PDF to print and assemble.', 'Print an image across A4 sheets', 'Source image details',
    'Margins leave space at the paper edge; overlap repeats an image strip to align adjacent sheets.',
    'Need separate image pieces instead of a printable PDF?', 'Split images and download a ZIP'
  ],
  'zh-CN': [
    '预览', '设置', '结果', '工作区导航',
    '{count} 片 · {format}', '{count} 张 A4 · {width} × {height} cm',
    '{columns} 列 × {rows} 行', '下载 {count} 页 PDF',
    '打印细节', '边距 {margin} mm · 重叠 {overlap} mm',
    '选择海报大小', '按纸张数', '按厘米', '设置宽度或高度',
    '海报宽度', '海报高度', '横向用几张纸', '纵向用几张纸', '海报宽度（厘米）', '海报高度（厘米）',
    '高度按图片比例自动计算，摘要显示所需总张数。',
    '宽度按图片比例自动计算，摘要显示所需总张数。',
    '点击总览中的纸张查看单页细节。', '打印时选择 100% / 实际大小。',
    '需要大海报？生成 A4 分页 PDF，打印后拼接。', '将图片分成多张 A4 打印', '原图详情',
    '边距在纸张边缘留白；重叠会重复一条图片区域，方便对齐相邻纸张。',
    '需要单独的图片块，而不是打印用的 PDF？', '分割图片并下载 ZIP'
  ],
  'zh-TW': [
    '預覽', '設定', '結果', '工作區導覽',
    '{count} 片 · {format}', '{count} 張 A4 · {width} × {height} cm',
    '{columns} 欄 × {rows} 列', '下載 {count} 頁 PDF',
    '列印細節', '邊界 {margin} mm · 重疊 {overlap} mm',
    '選擇海報大小', '依紙張數', '依公分', '設定寬度或高度',
    '海報寬度', '海報高度', '橫向使用幾張紙', '縱向使用幾張紙', '海報寬度（公分）', '海報高度（公分）',
    '高度依圖片比例自動計算，摘要顯示所需總張數。',
    '寬度依圖片比例自動計算，摘要顯示所需總張數。',
    '點選總覽中的紙張查看單頁細節。', '列印時選擇 100% / 實際大小。',
    '需要大海報？產生 A4 分頁 PDF，列印後拼接。', '將圖片分成多張 A4 列印', '原圖詳細資訊',
    '邊界在紙張邊緣留白；重疊會重複一條圖片區域，方便對齊相鄰紙張。',
    '需要獨立的圖片區塊，而非列印用的 PDF？', '分割圖片並下載 ZIP'
  ],
  ja: [
    'プレビュー', '設定', '分割結果', '作業エリアの移動',
    '{count}枚 · {format}', 'A4 {count}枚 · {width} × {height} cm',
    '{columns}列 × {rows}行', '{count}ページのPDFをダウンロード',
    '印刷の詳細設定', '余白 {margin} mm · 重なり {overlap} mm',
    'ポスターのサイズを選択', '用紙の枚数で指定', 'センチメートルで指定', '幅または高さを指定',
    'ポスターの幅', 'ポスターの高さ', '横に並べる用紙の枚数', '縦に並べる用紙の枚数', 'ポスターの幅（cm）', 'ポスターの高さ（cm）',
    '高さは画像の縦横比から自動計算されます。必要な用紙の総数は概要に表示されます。',
    '幅は画像の縦横比から自動計算されます。必要な用紙の総数は概要に表示されます。',
    '全体図の用紙をクリックすると、1枚ずつ確認できます。', '印刷時は100% / 実際のサイズを選択してください。',
    '大きなポスターにするなら、A4に分けたPDFを印刷して貼り合わせましょう。', '画像を複数のA4用紙に印刷', '元画像の詳細',
    '余白は用紙の端に空きを設けます。重なりは画像の一部を隣の用紙にも印刷し、位置合わせに使います。',
    '印刷用PDFではなく、分割した画像が必要ですか？', '画像を分割してZIPでダウンロード'
  ],
  ko: [
    '미리보기', '설정', '분할 결과', '작업 영역 이동',
    '{count}개 · {format}', 'A4 {count}장 · {width} × {height} cm',
    '{columns}열 × {rows}행', '{count}페이지 PDF 다운로드',
    '인쇄 세부 설정', '여백 {margin} mm · 겹침 {overlap} mm',
    '포스터 크기 선택', '용지 수로 지정', '센티미터로 지정', '너비 또는 높이 지정',
    '포스터 너비', '포스터 높이', '가로 용지 수', '세로 용지 수', '포스터 너비(cm)', '포스터 높이(cm)',
    '높이는 이미지 비율에 따라 자동 계산됩니다. 필요한 전체 용지 수는 요약에 표시됩니다.',
    '너비는 이미지 비율에 따라 자동 계산됩니다. 필요한 전체 용지 수는 요약에 표시됩니다.',
    '전체 보기에서 용지를 클릭하면 한 장씩 자세히 볼 수 있습니다.', '인쇄할 때 100% / 실제 크기를 선택하세요.',
    '큰 포스터가 필요하신가요? A4로 나눈 PDF를 인쇄한 후 이어 붙이세요.', '이미지를 여러 A4 용지에 인쇄', '원본 이미지 정보',
    '여백은 용지 가장자리에 빈 공간을 둡니다. 겹침은 이미지 일부를 반복하여 옆 용지와 맞추기 쉽게 합니다.',
    '인쇄용 PDF 대신 개별 이미지 조각이 필요한가요?', '이미지를 분할하고 ZIP으로 다운로드'
  ],
  es: [
    'Vista previa', 'Ajustes', 'Resultados', 'Secciones de trabajo',
    '{count} partes · {format}', '{count} hojas A4 · {width} × {height} cm',
    '{columns} × {rows} (columnas × filas)', 'Descargar PDF de {count} páginas',
    'Detalles de impresión', 'Margen {margin} mm · Solapamiento {overlap} mm',
    'Elegir tamaño del póster', 'Por número de hojas', 'En centímetros', 'Definir ancho o alto',
    'Ancho del póster', 'Alto del póster', 'Hojas a lo ancho', 'Hojas a lo alto', 'Ancho del póster (cm)', 'Alto del póster (cm)',
    'El alto se calcula según las proporciones de la imagen. El resumen indica el total de hojas.',
    'El ancho se calcula según las proporciones de la imagen. El resumen indica el total de hojas.',
    'Haz clic en una hoja de la vista general para verla en detalle.', 'Imprime al 100 % / Tamaño real.',
    '¿Quieres un póster grande? Crea un PDF en hojas A4 para imprimir y unir.', 'Imprimir una imagen en varias hojas A4', 'Detalles de la imagen original',
    'El margen deja espacio en el borde del papel; el solapamiento repite una franja de imagen para alinear las hojas contiguas.',
    '¿Necesitas partes de imagen por separado en lugar de un PDF para imprimir?', 'Dividir imágenes y descargar un ZIP'
  ],
  fr: [
    'Aperçu', 'Réglages', 'Résultats', 'Sections de l’espace de travail',
    '{count} morceaux · {format}', '{count} feuilles A4 · {width} × {height} cm',
    '{columns} × {rows} (colonnes × lignes)', 'Télécharger le PDF de {count} pages',
    'Détails d’impression', 'Marge {margin} mm · Chevauchement {overlap} mm',
    'Choisir la taille de l’affiche', 'Par nombre de feuilles', 'En centimètres', 'Définir la largeur ou la hauteur',
    'Largeur de l’affiche', 'Hauteur de l’affiche', 'Feuilles en largeur', 'Feuilles en hauteur', 'Largeur de l’affiche (cm)', 'Hauteur de l’affiche (cm)',
    'La hauteur suit les proportions de l’image. Le résumé indique le nombre total de feuilles.',
    'La largeur suit les proportions de l’image. Le résumé indique le nombre total de feuilles.',
    'Cliquez sur une feuille dans la vue d’ensemble pour voir ses détails.', 'Imprimez à 100 % / Taille réelle.',
    'Besoin d’une grande affiche ? Créez un PDF sur plusieurs feuilles A4 à imprimer et à assembler.', 'Imprimer une image sur plusieurs feuilles A4', 'Détails de l’image d’origine',
    'La marge laisse un espace au bord du papier ; le chevauchement répète une bande d’image pour aligner les feuilles voisines.',
    'Besoin de morceaux d’image séparés plutôt que d’un PDF à imprimer ?', 'Découper des images et télécharger un ZIP'
  ],
  de: [
    'Vorschau', 'Einstellungen', 'Ergebnisse', 'Bereiche des Arbeitsbereichs',
    '{count} Teile · {format}', '{count} A4-Blätter · {width} × {height} cm',
    '{columns} × {rows} (Spalten × Zeilen)', 'PDF mit {count} Seiten herunterladen',
    'Druckdetails', 'Rand {margin} mm · Überlappung {overlap} mm',
    'Postergröße wählen', 'Nach Blattanzahl', 'In Zentimetern', 'Breite oder Höhe festlegen',
    'Posterbreite', 'Posterhöhe', 'Blätter nebeneinander', 'Blätter übereinander', 'Posterbreite (cm)', 'Posterhöhe (cm)',
    'Die Höhe folgt dem Bildverhältnis. Die Zusammenfassung zeigt die gesamte Blattanzahl.',
    'Die Breite folgt dem Bildverhältnis. Die Zusammenfassung zeigt die gesamte Blattanzahl.',
    'Klicke in der Übersicht auf ein Blatt, um es im Detail anzusehen.', 'Mit 100 % / Tatsächliche Größe drucken.',
    'Ein großes Poster drucken? Erstelle ein PDF auf mehreren A4-Blättern zum Ausdrucken und Zusammenfügen.', 'Ein Bild auf mehreren A4-Blättern drucken', 'Details zum Originalbild',
    'Der Rand lässt Platz an der Papierkante; die Überlappung wiederholt einen Bildstreifen zum Ausrichten benachbarter Blätter.',
    'Brauchst du einzelne Bildteile statt eines PDFs zum Ausdrucken?', 'Bilder teilen und als ZIP herunterladen'
  ],
  pt: [
    'Prévia', 'Configurações', 'Resultados', 'Seções da área de trabalho',
    '{count} partes · {format}', '{count} folhas A4 · {width} × {height} cm',
    '{columns} × {rows} (colunas × linhas)', 'Baixar PDF de {count} páginas',
    'Detalhes de impressão', 'Margem {margin} mm · Sobreposição {overlap} mm',
    'Escolher tamanho do pôster', 'Por número de folhas', 'Em centímetros', 'Definir largura ou altura',
    'Largura do pôster', 'Altura do pôster', 'Folhas na largura', 'Folhas na altura', 'Largura do pôster (cm)', 'Altura do pôster (cm)',
    'A altura é calculada pela proporção da imagem. O resumo mostra o total de folhas.',
    'A largura é calculada pela proporção da imagem. O resumo mostra o total de folhas.',
    'Clique em uma folha na visão geral para ver os detalhes.', 'Imprima em 100% / Tamanho real.',
    'Quer um pôster grande? Crie um PDF em folhas A4 para imprimir e montar.', 'Imprimir uma imagem em várias folhas A4', 'Detalhes da imagem original',
    'A margem deixa espaço na borda do papel; a sobreposição repete uma faixa da imagem para alinhar folhas vizinhas.',
    'Precisa de partes da imagem separadas em vez de um PDF para imprimir?', 'Dividir imagens e baixar um ZIP'
  ],
  ru: [
    'Предпросмотр', 'Настройки', 'Результат', 'Разделы рабочей области',
    '{count} фрагментов · {format}', '{count} листов A4 · {width} × {height} см',
    '{columns} × {rows} (столбцы × строки)', 'Скачать PDF ({count} стр.)',
    'Параметры печати', 'Поля {margin} мм · Нахлёст {overlap} мм',
    'Выберите размер плаката', 'По количеству листов', 'В сантиметрах', 'Задать ширину или высоту',
    'Ширина плаката', 'Высота плаката', 'Листов по ширине', 'Листов по высоте', 'Ширина плаката (см)', 'Высота плаката (см)',
    'Высота рассчитывается по пропорциям изображения. В сводке указано общее число листов.',
    'Ширина рассчитывается по пропорциям изображения. В сводке указано общее число листов.',
    'Нажмите на лист в общем виде, чтобы рассмотреть его отдельно.', 'При печати выберите 100% / Фактический размер.',
    'Нужен большой плакат? Создайте PDF на нескольких листах A4, распечатайте и склейте их.', 'Напечатать изображение на нескольких листах A4', 'Сведения об исходном изображении',
    'Поля оставляют свободное место по краям бумаги, а нахлёст повторяет полосу изображения для совмещения соседних листов.',
    'Нужны отдельные фрагменты изображения вместо PDF для печати?', 'Разделить изображение и скачать ZIP'
  ],
  th: [
    'ตัวอย่าง', 'ตั้งค่า', 'ผลลัพธ์', 'ส่วนต่าง ๆ ของพื้นที่ทำงาน',
    '{count} ชิ้น · {format}', 'A4 {count} แผ่น · {width} × {height} ซม.',
    '{columns} คอลัมน์ × {rows} แถว', 'ดาวน์โหลด PDF {count} หน้า',
    'รายละเอียดการพิมพ์', 'ระยะขอบ {margin} มม. · ส่วนซ้อนทับ {overlap} มม.',
    'เลือกขนาดโปสเตอร์', 'กำหนดด้วยจำนวนแผ่น', 'กำหนดเป็นเซนติเมตร', 'กำหนดความกว้างหรือความสูง',
    'ความกว้างโปสเตอร์', 'ความสูงโปสเตอร์', 'จำนวนแผ่นตามแนวกว้าง', 'จำนวนแผ่นตามแนวสูง', 'ความกว้างโปสเตอร์ (ซม.)', 'ความสูงโปสเตอร์ (ซม.)',
    'ความสูงคำนวณตามสัดส่วนภาพ สรุปจะแสดงจำนวนแผ่นทั้งหมด',
    'ความกว้างคำนวณตามสัดส่วนภาพ สรุปจะแสดงจำนวนแผ่นทั้งหมด',
    'คลิกแผ่นกระดาษในภาพรวมเพื่อดูรายละเอียดแต่ละแผ่น', 'พิมพ์ที่ 100% / ขนาดจริง',
    'อยากได้โปสเตอร์ใหญ่? สร้าง PDF บนกระดาษ A4 หลายแผ่นแล้วพิมพ์มาต่อกัน', 'พิมพ์ภาพบนกระดาษ A4 หลายแผ่น', 'รายละเอียดภาพต้นฉบับ',
    'ระยะขอบเว้นพื้นที่ว่างริมกระดาษ ส่วนซ้อนทับพิมพ์ภาพบางส่วนซ้ำเพื่อช่วยจัดแนวแผ่นที่อยู่ติดกัน',
    'ต้องการไฟล์ภาพแยกเป็นชิ้นแทน PDF สำหรับพิมพ์ใช่ไหม?', 'แบ่งภาพและดาวน์โหลดเป็น ZIP'
  ]
};

const catalogs = Object.fromEntries(Object.entries(copy).map(([lang, values]) => {
  if (values.length !== keys.length) throw new Error(`Invalid ${lang} UX catalog: ${values.length} / ${keys.length}`);
  return [lang, Object.fromEntries(keys.map((key, index) => [key, values[index]]))];
}));

// Counted nouns need their native forms even though the numeric values are
// separately localized for display. The grid uses axis labels without counts.
const countedForms = {
  en: {
    piecesSummary: { one: '{count} piece · {format}' },
    printSummary: { one: '{count} A4 sheet · {width} × {height} cm' }
  },
  es: {
    piecesSummary: { one: '{count} parte · {format}' },
    printSummary: { one: '{count} hoja A4 · {width} × {height} cm' },
    downloadPdf: { one: 'Descargar PDF de {count} página' }
  },
  fr: {
    piecesSummary: { one: '{count} morceau · {format}' },
    printSummary: { one: '{count} feuille A4 · {width} × {height} cm' },
    downloadPdf: { one: 'Télécharger le PDF de {count} page' }
  },
  de: {
    piecesSummary: { one: '{count} Teil · {format}' },
    printSummary: { one: '{count} A4-Blatt · {width} × {height} cm' },
    downloadPdf: { one: 'PDF mit {count} Seite herunterladen' }
  },
  pt: {
    piecesSummary: { one: '{count} parte · {format}' },
    printSummary: { one: '{count} folha A4 · {width} × {height} cm' },
    downloadPdf: { one: 'Baixar PDF de {count} página' }
  },
  ru: {
    piecesSummary: { one: '{count} фрагмент · {format}', few: '{count} фрагмента · {format}' },
    printSummary: { one: '{count} лист A4 · {width} × {height} см', few: '{count} листа A4 · {width} × {height} см' }
  }
};

export function uxMessage(lang, key, values = {}) {
  const dictionary = catalogs[lang];
  if (!dictionary || !Object.hasOwn(dictionary, key)) throw new Error(`Missing ${lang} UX translation: ${key}`);
  let template = dictionary[key];
  if (countedForms[lang]?.[key] && values.count !== undefined) {
    const form = new Intl.PluralRules(lang).select(values.count);
    template = countedForms[lang][key][form] ?? template;
  }
  return template.replace(/\{(\w+)\}/g, (_, name) => {
    if (!Object.hasOwn(values, name) || values[name] === undefined || values[name] === null) {
      throw new Error(`Missing ${key} parameter: ${name}`);
    }
    return typeof values[name] === 'number'
      ? new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(values[name])
      : String(values[name]);
  });
}
