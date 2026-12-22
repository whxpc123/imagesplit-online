// Plain-text crop copy shared by the static builder and browser controls.
const catalogs={
  en:{
    mode:'Crop',cropTool:'Crop image',modeHint:'Select an area to keep',
    help:'Crop: move the selection or drag its handles. Download the crop, or apply it before splitting.',
    ratio:'Aspect ratio',free:'Free selection',original:'Original ratio',precise:'Exact pixels',
    x:'X position (px)',y:'Y position (px)',width:'Width (px)',height:'Height (px)',
    reset:'Reset crop',cancel:'Cancel crop',apply:'Apply crop & split',download:'Download crop · {format}',
    move:'Move crop selection',resize:'Resize crop: {handle}',summary:'Crop: {width} × {height} px',
    applied:'Applied crop: {width} × {height} px',restore:'Restore original',
    cutsReset:'Custom cuts were reset for the new image area.',
    invalid:'Enter a valid crop area inside the original image.',
    ratioTooSmall:'The image is too small for this aspect ratio.',downloaded:'Crop downloaded.',
    faqQuestion:'Can I crop before splitting?',
    faqAnswer:'Yes. Choose Crop, use a free selection or an aspect ratio, and adjust exact pixels if needed. Download the crop as PNG, JPG or WebP, or apply it to any split mode. The original image stays available: Restore original removes the applied crop. Applying or restoring a crop resets custom cut lines. Exports use the selected original pixels without upscaling.',
    editing:'Editing crop: {width} × {height} px',selection:'Crop selection',
    feature:'Rectangular crop with reversible crop-before-split',
    handleNw:'top left',handleN:'top edge',handleNe:'top right',handleE:'right edge',
    handleSe:'bottom right',handleS:'bottom edge',handleSw:'bottom left',handleW:'left edge'
  },
  'zh-CN':{
    mode:'裁剪',cropTool:'裁剪图片',modeHint:'选择要保留的区域',
    help:'裁剪：移动选区或拖动手柄。可直接下载裁剪图片，也可先应用裁剪再分割。',
    ratio:'宽高比例',free:'自由选区',original:'原图比例',precise:'精确像素',
    x:'横坐标（像素）',y:'纵坐标（像素）',width:'宽度（像素）',height:'高度（像素）',
    reset:'重置裁剪',cancel:'取消裁剪',apply:'应用裁剪并分割',download:'下载裁剪图片 · {format}',
    move:'移动裁剪选区',resize:'调整裁剪：{handle}',summary:'裁剪：{width} × {height} 像素',
    applied:'已应用裁剪：{width} × {height} 像素',restore:'恢复原图',
    cutsReset:'图片工作区域已改变，自定义切线已重置。',
    invalid:'请输入原图范围内的有效裁剪区域。',
    ratioTooSmall:'图片太小，无法使用此比例。',downloaded:'裁剪图片已下载。',
    faqQuestion:'可以先裁剪再分割吗？',
    faqAnswer:'可以。选择“裁剪”，使用自由选区或固定比例，也可输入精确像素。裁剪图片可直接下载为 PNG、JPG 或 WebP，或应用到任意分割模式。原图会保留，点击“恢复原图”即可移除已应用的裁剪。应用或恢复裁剪会重置自定义切线。导出使用所选区域的原始像素，不放大。',
    editing:'正在编辑裁剪：{width} × {height} 像素',selection:'裁剪选区',
    feature:'矩形裁剪，可先裁剪再分割并恢复原图',
    handleNw:'左上角',handleN:'上边缘',handleNe:'右上角',handleE:'右边缘',
    handleSe:'右下角',handleS:'下边缘',handleSw:'左下角',handleW:'左边缘'
  },
  ja:{
    mode:'切り抜き',cropTool:'画像を切り抜く',modeHint:'残す範囲を選択',
    help:'切り抜き：選択範囲を移動するか、ハンドルをドラッグします。そのまま保存するか、適用してから分割できます。',
    ratio:'縦横比',free:'自由選択',original:'元画像の比率',precise:'ピクセルで指定',
    x:'横位置（px）',y:'縦位置（px）',width:'幅（px）',height:'高さ（px）',
    reset:'切り抜きをリセット',cancel:'切り抜きをキャンセル',apply:'適用して分割',download:'切り抜きを保存 · {format}',
    move:'切り抜き範囲を移動',resize:'切り抜きサイズを変更：{handle}',summary:'切り抜き：{width} × {height} px',
    applied:'適用済みの切り抜き：{width} × {height} px',restore:'元画像に戻す',
    cutsReset:'画像の作業範囲が変わったため、カスタム分割線をリセットしました。',
    invalid:'元画像の範囲内で有効な切り抜き範囲を入力してください。',
    ratioTooSmall:'画像が小さすぎるため、この縦横比を使用できません。',downloaded:'切り抜きを保存しました。',
    faqQuestion:'切り抜いてから分割できますか？',
    faqAnswer:'はい。「切り抜き」で自由選択または縦横比を選び、必要に応じてピクセル単位で調整します。PNG、JPG、WebPで保存するか、任意の分割モードに適用できます。元画像は保持され、「元画像に戻す」で適用済みの切り抜きを解除できます。切り抜きの適用や解除でカスタム分割線はリセットされます。選択した元画像のピクセルを拡大せずに書き出します。',
    editing:'切り抜きを編集中：{width} × {height} px',selection:'切り抜き範囲',
    feature:'長方形の切り抜きと、元に戻せる分割前の切り抜き',
    handleNw:'左上',handleN:'上辺',handleNe:'右上',handleE:'右辺',
    handleSe:'右下',handleS:'下辺',handleSw:'左下',handleW:'左辺'
  },
  ko:{
    mode:'자르기',cropTool:'이미지 자르기',modeHint:'남길 영역 선택',
    help:'자르기: 선택 영역을 이동하거나 조절점을 드래그하세요. 바로 다운로드하거나 적용한 뒤 분할할 수 있습니다.',
    ratio:'가로세로 비율',free:'자유 선택',original:'원본 비율',precise:'정확한 픽셀 입력',
    x:'가로 위치(px)',y:'세로 위치(px)',width:'너비(px)',height:'높이(px)',
    reset:'자르기 초기화',cancel:'자르기 취소',apply:'자르기 적용 후 분할',download:'자른 이미지 다운로드 · {format}',
    move:'자르기 선택 영역 이동',resize:'자르기 크기 조절: {handle}',summary:'자르기: {width} × {height}px',
    applied:'적용된 자르기: {width} × {height}px',restore:'원본 복원',
    cutsReset:'이미지 작업 영역이 바뀌어 사용자 지정 분할선을 초기화했습니다.',
    invalid:'원본 이미지 안에서 올바른 자르기 영역을 입력하세요.',
    ratioTooSmall:'이미지가 너무 작아 이 비율을 사용할 수 없습니다.',downloaded:'자른 이미지를 다운로드했습니다.',
    faqQuestion:'자른 뒤 분할할 수 있나요?',
    faqAnswer:'네. 자르기에서 자유 영역이나 가로세로 비율을 선택하고 필요하면 픽셀 단위로 조절하세요. 자른 이미지를 PNG, JPG, WebP로 바로 다운로드하거나 모든 분할 모드에 적용할 수 있습니다. 원본 이미지는 유지되며 원본 복원을 누르면 적용된 자르기를 해제합니다. 자르기를 적용하거나 복원하면 사용자 지정 분할선은 초기화됩니다. 선택한 원본 픽셀을 확대하지 않고 내보냅니다.',
    editing:'자르기 편집 중: {width} × {height}px',selection:'자르기 선택 영역',
    feature:'원본 복원이 가능한 사각형 자르기 및 자르기 후 분할',
    handleNw:'왼쪽 위',handleN:'위쪽 가장자리',handleNe:'오른쪽 위',handleE:'오른쪽 가장자리',
    handleSe:'오른쪽 아래',handleS:'아래쪽 가장자리',handleSw:'왼쪽 아래',handleW:'왼쪽 가장자리'
  },
  'zh-TW':{
    mode:'裁切',cropTool:'裁切圖片',modeHint:'選擇要保留的區域',
    help:'裁切：移動選取範圍或拖曳控制點。可直接下載裁切圖片，也可先套用裁切再分割。',
    ratio:'長寬比例',free:'自由選取',original:'原圖比例',precise:'精確像素',
    x:'橫座標（像素）',y:'縱座標（像素）',width:'寬度（像素）',height:'高度（像素）',
    reset:'重設裁切',cancel:'取消裁切',apply:'套用裁切並分割',download:'下載裁切圖片 · {format}',
    move:'移動裁切範圍',resize:'調整裁切：{handle}',summary:'裁切：{width} × {height} 像素',
    applied:'已套用裁切：{width} × {height} 像素',restore:'還原原圖',
    cutsReset:'圖片工作區域已變更，自訂切線已重設。',
    invalid:'請輸入原圖範圍內的有效裁切區域。',
    ratioTooSmall:'圖片太小，無法使用此比例。',downloaded:'裁切圖片已下載。',
    faqQuestion:'可以先裁切再分割嗎？',
    faqAnswer:'可以。選擇「裁切」，使用自由選取或固定比例，也可輸入精確像素。裁切圖片可直接下載為 PNG、JPG 或 WebP，或套用到任意分割模式。原圖會保留，點選「還原原圖」即可移除已套用的裁切。套用或還原裁切會重設自訂切線。匯出使用所選區域的原始像素，不放大。',
    editing:'正在編輯裁切：{width} × {height} 像素',selection:'裁切範圍',
    feature:'矩形裁切，可先裁切再分割並還原原圖',
    handleNw:'左上角',handleN:'上邊緣',handleNe:'右上角',handleE:'右邊緣',
    handleSe:'右下角',handleS:'下邊緣',handleSw:'左下角',handleW:'左邊緣'
  },
  es:{
    mode:'Recortar',cropTool:'Recortar imagen',modeHint:'Elige el área que quieres conservar',
    help:'Recorte: mueve la selección o arrastra sus tiradores. Descarga el recorte o aplícalo antes de dividir.',
    ratio:'Relación de aspecto',free:'Selección libre',original:'Proporción original',precise:'Píxeles exactos',
    x:'Posición X (px)',y:'Posición Y (px)',width:'Ancho (px)',height:'Alto (px)',
    reset:'Restablecer recorte',cancel:'Cancelar recorte',apply:'Aplicar recorte y dividir',download:'Descargar recorte · {format}',
    move:'Mover selección de recorte',resize:'Cambiar tamaño del recorte: {handle}',summary:'Recorte: {width} × {height} px',
    applied:'Recorte aplicado: {width} × {height} px',restore:'Restaurar original',
    cutsReset:'Se han restablecido las líneas de corte personalizadas para la nueva área de imagen.',
    invalid:'Introduce un área de recorte válida dentro de la imagen original.',
    ratioTooSmall:'La imagen es demasiado pequeña para esta proporción.',downloaded:'Recorte descargado.',
    faqQuestion:'¿Puedo recortar antes de dividir?',
    faqAnswer:'Sí. Elige Recortar, usa una selección libre o una proporción y ajusta los píxeles exactos si lo necesitas. Descarga el recorte como PNG, JPG o WebP, o aplícalo a cualquier modo de división. La imagen original se conserva: Restaurar original elimina el recorte aplicado. Aplicar o restaurar un recorte restablece las líneas de corte personalizadas. Se exportan los píxeles originales seleccionados sin ampliar.',
    editing:'Editando recorte: {width} × {height} px',selection:'Selección de recorte',
    feature:'Recorte rectangular reversible antes de dividir',
    handleNw:'esquina superior izquierda',handleN:'borde superior',handleNe:'esquina superior derecha',handleE:'borde derecho',
    handleSe:'esquina inferior derecha',handleS:'borde inferior',handleSw:'esquina inferior izquierda',handleW:'borde izquierdo'
  },
  fr:{
    mode:'Recadrer',cropTool:'Recadrer l’image',modeHint:'Choisissez la zone à conserver',
    help:'Recadrage : déplacez la sélection ou faites glisser ses poignées. Téléchargez le recadrage ou appliquez-le avant le découpage.',
    ratio:'Rapport largeur/hauteur',free:'Sélection libre',original:'Proportions d’origine',precise:'Pixels exacts',
    x:'Position X (px)',y:'Position Y (px)',width:'Largeur (px)',height:'Hauteur (px)',
    reset:'Réinitialiser le recadrage',cancel:'Annuler le recadrage',apply:'Appliquer et découper',download:'Télécharger le recadrage · {format}',
    move:'Déplacer la zone de recadrage',resize:'Redimensionner le recadrage : {handle}',summary:'Recadrage : {width} × {height} px',
    applied:'Recadrage appliqué : {width} × {height} px',restore:'Restaurer l’original',
    cutsReset:'Les lignes de découpe personnalisées ont été réinitialisées pour la nouvelle zone d’image.',
    invalid:'Saisissez une zone de recadrage valide dans l’image d’origine.',
    ratioTooSmall:'L’image est trop petite pour ces proportions.',downloaded:'Recadrage téléchargé.',
    faqQuestion:'Puis-je recadrer avant de découper ?',
    faqAnswer:'Oui. Choisissez Recadrer, utilisez une sélection libre ou des proportions fixes et ajustez les pixels si nécessaire. Téléchargez le recadrage en PNG, JPG ou WebP, ou appliquez-le à tout mode de découpage. L’image d’origine reste disponible : Restaurer l’original supprime le recadrage appliqué. Appliquer ou annuler un recadrage réinitialise les lignes de découpe personnalisées. L’export utilise les pixels d’origine sélectionnés sans agrandissement.',
    editing:'Recadrage en cours : {width} × {height} px',selection:'Zone de recadrage',
    feature:'Recadrage rectangulaire réversible avant le découpage',
    handleNw:'coin supérieur gauche',handleN:'bord supérieur',handleNe:'coin supérieur droit',handleE:'bord droit',
    handleSe:'coin inférieur droit',handleS:'bord inférieur',handleSw:'coin inférieur gauche',handleW:'bord gauche'
  },
  de:{
    mode:'Zuschneiden',cropTool:'Bild zuschneiden',modeHint:'Zu behaltenden Bereich wählen',
    help:'Zuschnitt: Verschieben Sie die Auswahl oder ziehen Sie an den Griffen. Laden Sie den Zuschnitt herunter oder wenden Sie ihn vor dem Teilen an.',
    ratio:'Seitenverhältnis',free:'Freie Auswahl',original:'Originalverhältnis',precise:'Genaue Pixelwerte',
    x:'X-Position (px)',y:'Y-Position (px)',width:'Breite (px)',height:'Höhe (px)',
    reset:'Zuschnitt zurücksetzen',cancel:'Zuschnitt abbrechen',apply:'Zuschnitt anwenden und teilen',download:'Zuschnitt herunterladen · {format}',
    move:'Zuschnittauswahl verschieben',resize:'Zuschnittgröße ändern: {handle}',summary:'Zuschnitt: {width} × {height} px',
    applied:'Angewandter Zuschnitt: {width} × {height} px',restore:'Original wiederherstellen',
    cutsReset:'Die benutzerdefinierten Schnittlinien wurden für den neuen Bildbereich zurückgesetzt.',
    invalid:'Geben Sie einen gültigen Zuschnitt innerhalb des Originalbildes ein.',
    ratioTooSmall:'Das Bild ist für dieses Seitenverhältnis zu klein.',downloaded:'Zuschnitt heruntergeladen.',
    faqQuestion:'Kann ich das Bild vor dem Teilen zuschneiden?',
    faqAnswer:'Ja. Wählen Sie Zuschneiden, nutzen Sie eine freie Auswahl oder ein Seitenverhältnis und passen Sie bei Bedarf die Pixelwerte an. Laden Sie den Zuschnitt als PNG, JPG oder WebP herunter oder wenden Sie ihn auf einen beliebigen Teilungsmodus an. Das Original bleibt verfügbar: Original wiederherstellen entfernt den angewandten Zuschnitt. Anwenden oder Wiederherstellen setzt benutzerdefinierte Schnittlinien zurück. Der Export verwendet die ausgewählten Originalpixel ohne Vergrößerung.',
    editing:'Zuschnitt wird bearbeitet: {width} × {height} px',selection:'Zuschnittauswahl',
    feature:'Rechteckiger Zuschnitt vor dem Teilen mit Wiederherstellung des Originals',
    handleNw:'oben links',handleN:'obere Kante',handleNe:'oben rechts',handleE:'rechte Kante',
    handleSe:'unten rechts',handleS:'untere Kante',handleSw:'unten links',handleW:'linke Kante'
  },
  pt:{
    mode:'Recortar',cropTool:'Recortar imagem',modeHint:'Selecione a área que deseja manter',
    help:'Recorte: mova a seleção ou arraste as alças. Baixe o recorte ou aplique-o antes de dividir.',
    ratio:'Proporção da imagem',free:'Seleção livre',original:'Proporção original',precise:'Pixels exatos',
    x:'Posição X (px)',y:'Posição Y (px)',width:'Largura (px)',height:'Altura (px)',
    reset:'Redefinir recorte',cancel:'Cancelar recorte',apply:'Aplicar recorte e dividir',download:'Baixar recorte · {format}',
    move:'Mover seleção de recorte',resize:'Redimensionar recorte: {handle}',summary:'Recorte: {width} × {height} px',
    applied:'Recorte aplicado: {width} × {height} px',restore:'Restaurar original',
    cutsReset:'As linhas de corte personalizadas foram redefinidas para a nova área da imagem.',
    invalid:'Insira uma área de recorte válida dentro da imagem original.',
    ratioTooSmall:'A imagem é pequena demais para esta proporção.',downloaded:'Recorte baixado.',
    faqQuestion:'Posso recortar antes de dividir?',
    faqAnswer:'Sim. Escolha Recortar, use uma seleção livre ou uma proporção e ajuste os pixels exatos se necessário. Baixe o recorte em PNG, JPG ou WebP ou aplique-o a qualquer modo de divisão. A imagem original é mantida: Restaurar original remove o recorte aplicado. Aplicar ou restaurar um recorte redefine as linhas de corte personalizadas. A exportação usa os pixels originais selecionados sem ampliar.',
    editing:'Editando recorte: {width} × {height} px',selection:'Seleção de recorte',
    feature:'Recorte retangular reversível antes da divisão',
    handleNw:'canto superior esquerdo',handleN:'borda superior',handleNe:'canto superior direito',handleE:'borda direita',
    handleSe:'canto inferior direito',handleS:'borda inferior',handleSw:'canto inferior esquerdo',handleW:'borda esquerda'
  },
  ru:{
    mode:'Обрезать',cropTool:'Обрезать изображение',modeHint:'Выберите область, которую нужно оставить',
    help:'Обрезка: перемещайте выделение или тяните за маркеры. Скачайте результат или примените обрезку перед разделением.',
    ratio:'Соотношение сторон',free:'Свободное выделение',original:'Пропорции оригинала',precise:'Точные пиксели',
    x:'Позиция X (пикс.)',y:'Позиция Y (пикс.)',width:'Ширина (пикс.)',height:'Высота (пикс.)',
    reset:'Сбросить обрезку',cancel:'Отменить обрезку',apply:'Применить обрезку и разделить',download:'Скачать обрезку · {format}',
    move:'Переместить область обрезки',resize:'Изменить размер обрезки: {handle}',summary:'Обрезка: {width} × {height} пикс.',
    applied:'Применена обрезка: {width} × {height} пикс.',restore:'Восстановить оригинал',
    cutsReset:'Линии произвольного разреза сброшены для новой области изображения.',
    invalid:'Укажите допустимую область обрезки внутри исходного изображения.',
    ratioTooSmall:'Изображение слишком маленькое для этого соотношения сторон.',downloaded:'Обрезанное изображение скачано.',
    faqQuestion:'Можно ли обрезать изображение перед разделением?',
    faqAnswer:'Да. Выберите «Обрезать», задайте свободную область или соотношение сторон и при необходимости уточните пиксели. Скачайте результат в PNG, JPG или WebP либо примените его к любому режиму разделения. Исходное изображение сохраняется: «Восстановить оригинал» удаляет применённую обрезку. Применение или отмена обрезки сбрасывает линии произвольного разреза. Экспорт использует выбранные исходные пиксели без увеличения.',
    editing:'Редактирование обрезки: {width} × {height} пикс.',selection:'Область обрезки',
    feature:'Прямоугольная обрезка перед разделением с восстановлением оригинала',
    handleNw:'верхний левый угол',handleN:'верхний край',handleNe:'верхний правый угол',handleE:'правый край',
    handleSe:'нижний правый угол',handleS:'нижний край',handleSw:'нижний левый угол',handleW:'левый край'
  },
  th:{
    mode:'ครอบตัด',cropTool:'ครอบตัดรูปภาพ',modeHint:'เลือกพื้นที่ที่ต้องการเก็บไว้',
    help:'ครอบตัด: ย้ายพื้นที่ที่เลือกหรือลากจุดปรับขนาด ดาวน์โหลดภาพที่ครอบตัด หรือใช้พื้นที่นี้ก่อนแบ่งภาพ',
    ratio:'อัตราส่วนภาพ',free:'เลือกอย่างอิสระ',original:'อัตราส่วนต้นฉบับ',precise:'ระบุพิกเซลที่แน่นอน',
    x:'ตำแหน่ง X (พิกเซล)',y:'ตำแหน่ง Y (พิกเซล)',width:'ความกว้าง (พิกเซล)',height:'ความสูง (พิกเซล)',
    reset:'รีเซ็ตการครอบตัด',cancel:'ยกเลิกการครอบตัด',apply:'ใช้การครอบตัดแล้วแบ่งภาพ',download:'ดาวน์โหลดภาพที่ครอบตัด · {format}',
    move:'ย้ายพื้นที่ครอบตัด',resize:'ปรับขนาดการครอบตัด: {handle}',summary:'ครอบตัด: {width} × {height} พิกเซล',
    applied:'ใช้การครอบตัดแล้ว: {width} × {height} พิกเซล',restore:'คืนค่าภาพต้นฉบับ',
    cutsReset:'รีเซ็ตเส้นตัดที่กำหนดเองให้ตรงกับพื้นที่ภาพใหม่แล้ว',
    invalid:'โปรดระบุพื้นที่ครอบตัดที่ถูกต้องภายในภาพต้นฉบับ',
    ratioTooSmall:'ภาพมีขนาดเล็กเกินไปสำหรับอัตราส่วนนี้',downloaded:'ดาวน์โหลดภาพที่ครอบตัดแล้ว',
    faqQuestion:'ครอบตัดก่อนแบ่งภาพได้ไหม?',
    faqAnswer:'ได้ เลือกครอบตัด แล้วเลือกพื้นที่อย่างอิสระหรือกำหนดอัตราส่วน และระบุพิกเซลที่แน่นอนได้ตามต้องการ ดาวน์โหลดภาพเป็น PNG, JPG หรือ WebP หรือใช้กับโหมดแบ่งภาพใดก็ได้ ภาพต้นฉบับยังคงอยู่ กดคืนค่าภาพต้นฉบับเพื่อลบการครอบตัดที่ใช้ไว้ การใช้หรือคืนค่าการครอบตัดจะรีเซ็ตเส้นตัดที่กำหนดเอง ไฟล์ส่งออกใช้พิกเซลต้นฉบับที่เลือกโดยไม่ขยายภาพ',
    editing:'กำลังแก้ไขการครอบตัด: {width} × {height} พิกเซล',selection:'พื้นที่ครอบตัด',
    feature:'ครอบตัดสี่เหลี่ยมก่อนแบ่งภาพและคืนค่าภาพต้นฉบับได้',
    handleNw:'มุมซ้ายบน',handleN:'ขอบบน',handleNe:'มุมขวาบน',handleE:'ขอบขวา',
    handleSe:'มุมขวาล่าง',handleS:'ขอบล่าง',handleSw:'มุมซ้ายล่าง',handleW:'ขอบซ้าย'
  }
};

const parameters=text=>[...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort().join(',');
const keys=Object.keys(catalogs.en);
for(const [lang,catalog] of Object.entries(catalogs)){
  if(Object.keys(catalog).length!==keys.length)throw new Error(`Incomplete crop language: ${lang}`);
  for(const key of keys){
    if(typeof catalog[key]!=='string'||!catalog[key].trim())throw new Error(`Missing ${lang} crop message: ${key}`);
    if(parameters(catalog[key])!==parameters(catalogs.en[key]))throw new Error(`Invalid ${lang} crop parameters: ${key}`);
  }
}

/** Return plain text only; consumers must use textContent or HTML escaping. */
export function cropMessage(lang,key,values={}){
  if(!Object.hasOwn(catalogs,lang))throw new Error(`Unsupported crop language: ${lang}`);
  const catalog=catalogs[lang];
  if(!Object.hasOwn(catalog,key))throw new Error(`Unknown crop message: ${key}`);
  return catalog[key].replace(/\{(\w+)\}/g,(_,parameter)=>{
    if(!Object.hasOwn(values,parameter)||values[parameter]===undefined||values[parameter]===null)throw new Error(`Missing crop message value: ${parameter}`);
    return String(values[parameter]);
  });
}
