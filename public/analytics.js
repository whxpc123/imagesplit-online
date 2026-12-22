/* ImageSplit analytics: production only, allowlisted fields, explicit opt-out respected. */
(() => {
  'use strict';
  const ID = 'G-0SJD1EQ9MQ';
  const PVUV_SITE = 'Ecpg7DVL';
  const KEY = 'imagesplit.analytics.v1';
  const paths = /* localized-paths:start */["/","/zh/","/ja/","/ko/","/zh-tw/","/es/","/fr/","/de/","/pt/","/ru/","/th/","/split-image-for-printing/","/zh/split-image-for-printing/","/ja/split-image-for-printing/","/ko/split-image-for-printing/","/zh-tw/split-image-for-printing/","/es/split-image-for-printing/","/fr/split-image-for-printing/","/de/split-image-for-printing/","/pt/split-image-for-printing/","/ru/split-image-for-printing/","/th/split-image-for-printing/","/merger/","/zh/merger/","/ja/merger/","/ko/merger/","/zh-tw/merger/","/es/merger/","/fr/merger/","/de/merger/","/pt/merger/","/ru/merger/","/th/merger/","/privacy/"]/* localized-paths:end */;
  if (location.hostname !== 'www.imagesplit.online' || location.protocol !== 'https:' || !paths.includes(location.pathname)) return;
  const language = document.documentElement.lang;
  // Generated from the same locale sources as the workbench; keep this bootstrap standalone.
  const additionalLocales = /* expanded-locales:start */{"zh-TW":{"Analytics settings":"分析統計設定","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"Google Analytics 使用 Cookie 統計瀏覽次數與工具使用情況。你可以在這裡關閉分析統計。圖片與檔案名稱仍保留在你的裝置上。","Turn off analytics":"關閉分析統計","Turn on analytics":"開啟分析統計","Privacy details":"隱私權說明"},"es":{"Analytics settings":"Configuración de estadísticas","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"Google Analytics usa cookies para medir las visitas y el uso de las herramientas. Puedes desactivar las estadísticas aquí. Las imágenes y los nombres de archivo permanecen en tu dispositivo.","Turn off analytics":"Desactivar estadísticas","Turn on analytics":"Activar estadísticas","Privacy details":"Información de privacidad"},"fr":{"Analytics settings":"Préférences de mesure d’audience","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"Google Analytics utilise des cookies pour mesurer les visites et l’utilisation des outils. Vous pouvez désactiver les statistiques ici. Les images et les noms de fichiers restent sur votre appareil.","Turn off analytics":"Désactiver les statistiques","Turn on analytics":"Activer les statistiques","Privacy details":"Informations sur la confidentialité"},"de":{"Analytics settings":"Statistikeinstellungen","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"Google Analytics verwendet Cookies, um Besuche und die Nutzung des Werkzeugs zu erfassen. Du kannst die Statistik hier deaktivieren. Bilder und Dateinamen bleiben auf deinem Gerät.","Turn off analytics":"Statistik deaktivieren","Turn on analytics":"Statistik aktivieren","Privacy details":"Informationen zum Datenschutz"},"pt":{"Analytics settings":"Configurações de estatísticas","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"O Google Analytics usa cookies para medir as visitas e o uso das ferramentas. Você pode desativar as estatísticas aqui. As imagens e os nomes dos arquivos permanecem no seu dispositivo.","Turn off analytics":"Desativar estatísticas","Turn on analytics":"Ativar estatísticas","Privacy details":"Informações de privacidade"},"ru":{"Analytics settings":"Настройки аналитики","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"Google Analytics использует файлы cookie для статистики посещений и использования инструмента. Здесь можно отключить аналитику. Изображения и имена файлов остаются на вашем устройстве.","Turn off analytics":"Отключить аналитику","Turn on analytics":"Включить аналитику","Privacy details":"Подробнее о конфиденциальности"},"th":{"Analytics settings":"การตั้งค่าการวิเคราะห์","Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.":"Google Analytics ใช้คุกกี้เพื่อเก็บสถิติการเข้าชมและการใช้งานเครื่องมือ คุณปิดการวิเคราะห์ได้ที่นี่ รูปภาพและชื่อไฟล์ยังอยู่บนอุปกรณ์ของคุณ","Turn off analytics":"ปิดการวิเคราะห์","Turn on analytics":"เปิดการวิเคราะห์","Privacy details":"ข้อมูลความเป็นส่วนตัว"}}/* expanded-locales:end */;
  const lang = additionalLocales[language] ? language : language.startsWith('zh') ? 'zh-CN' : language.startsWith('ja') ? 'ja' : language.startsWith('ko') ? 'ko' : 'en';
  const t = (en, cn, ja, ko) => additionalLocales[lang]?.[en] ?? ({en, 'zh-CN':cn, ja, ko})[lang];
  const denied = {analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'};
  let choice = 'unknown', loaded = false, active = false;
  const starts = new Map();
  const seen = new Set();
  const readChoice = () => { try {const v=JSON.parse(localStorage.getItem(KEY)); return v && Date.now()-v.at < 180*86400000 && ['granted','denied'].includes(v.value) ? v.value : 'unknown';} catch {return 'unknown';} };
  const gtag = function () { window.dataLayer.push(arguments); };
  function loadTrafficStats() {
    // PVUV records the page and referring URLs. Skip visits that could include private URL parameters.
    if (location.search || location.hash || /[?#]/.test(document.referrer)) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.pvuv.ai/f.js';
    script.referrerPolicy = 'origin';
    script.setAttribute('data-api', 'https://in.pvuv.ai');
    script.setAttribute('data-site', PVUV_SITE);
    script.setAttribute('data-cookieless', 'always');
    script.setAttribute('data-sensors', 'off');
    script.setAttribute('data-downloads', 'off');
    script.setAttribute('data-exit-intent', 'off');
    script.setAttribute('data-spa', 'false');
    document.head.append(script);
  }
  function enable() {
    if (active) return;
    active = true; window['ga-disable-'+ID] = false;
    if (!loaded) {
      loaded = true; window.dataLayer = []; window.gtag = gtag;
      gtag('consent','default',denied);
      gtag('set','ads_data_redaction',true);
      gtag('consent','update',{...denied,analytics_storage:'granted'});
      gtag('js',new Date());
      let referrer = '';
      try {referrer = new URL(document.referrer).origin + '/';} catch {}
      gtag('config',ID,{
        send_page_view:false, allow_google_signals:false, allow_ad_personalization_signals:false,
        cookie_domain:'www.imagesplit.online', cookie_expires:180*86400,
        page_location:location.origin+location.pathname, page_referrer:referrer,
        page_title:document.title,
        ...(new URLSearchParams(location.search).get('analytics_debug')==='1'?{debug_mode:true}:{})
      });
      const script = document.createElement('script'); script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id='+ID;
      script.referrerPolicy = 'origin'; document.head.append(script);
    } else gtag('consent','update',{...denied,analytics_storage:'granted'});
    gtag('event','page_view',{send_to:ID,measurement_version:2});
  }
  function disable() {
    active = false; window['ga-disable-'+ID] = true;
    starts.clear(); seen.clear();
    if (loaded) gtag('consent','update',denied);
    for (const item of document.cookie.split(';')) {
      const name = item.trim().split('=')[0];
      if (name !== '_ga' && name !== '_ga_0SJD1EQ9MQ') continue;
      for (const domain of ['', '; Domain=www.imagesplit.online', '; Domain=.www.imagesplit.online'])
        document.cookie = name+'=; Max-Age=0; Path=/; SameSite=Lax; Secure'+domain;
    }
  }
  function apply(value, persist = true) {
    choice = value;
    if (persist) try {localStorage.setItem(KEY,JSON.stringify({value,at:Date.now()}));} catch {}
    if (value==='denied') disable(); else enable();
    const panel=document.getElementById('analytics-choice');
    if (panel) panel.hidden=true;
    document.getElementById('analytics-settings')?.setAttribute('aria-expanded','false');
  }
  document.addEventListener('imagesplit:task', ({detail:d}) => {
    if (!active || !d || d.version!==1 || !['split','merge','print'].includes(d.tool) || !Number.isInteger(d.taskId)) return;
    if (!['task_start','result_ready','export_requested','task_failed','task_cancelled'].includes(d.name)) return;
    const key=d.tool+':'+d.taskId;
    // Never replay work performed while analytics was off. Input rejection is independent of an accepted task.
    if (d.name==='task_start') {
      if (starts.has(key)) return;
      starts.set(key,d.sample===true?'sample':'user');
    }
    const rejected=d.name==='task_failed' && d.reason==='input';
    if (!starts.has(key) && !rejected) return;
    if (d.name==='result_ready') {if(seen.has(key))return;seen.add(key);}
    const params={send_to:ID,measurement_version:2,tool:d.tool,input_kind:rejected?'rejected':starts.get(key),site_language:lang};
    if (d.tool!=='merge' && ['grid','ruler','carousel','horizontal','vertical','pixels','shapes','crop','a4'].includes(d.mode)) params.split_mode=d.mode;
    if (d.tool==='merge' && ['vertical','horizontal','grid','custom'].includes(d.merge_layout)) params.merge_layout=d.merge_layout;
    if (d.mode==='shapes' && ['triangle','jigsaw','circle','heart','star','hexagon'].includes(d.shape_preset)) params.shape_preset=d.shape_preset;
    if (['png','jpg','webp','zip','pdf'].includes(d.format)) params.output_format=d.format;
    if (['input','export'].includes(d.reason)) params.failure_stage=d.reason;
    if (Number.isInteger(d.count) && d.count>=1 && d.count<=(d.tool==='print'?100:400)) params.piece_count=d.count;
    gtag('event',d.name,params);
  });
  function init() {
    const footer=document.querySelector('footer'); if(!footer)return;
    const button=document.createElement('button');button.type='button';button.className='text-button';
    button.id='analytics-settings';button.textContent=t('Analytics settings','统计设置','アクセス解析の設定','분석 설정');
    button.setAttribute('aria-controls','analytics-choice');button.setAttribute('aria-expanded','false');footer.append(button);
    const panel=document.createElement('section');panel.id='analytics-choice';panel.className='analytics-choice';
    panel.setAttribute('aria-label',t('Analytics settings','统计设置','アクセス解析の設定','분석 설정'));panel.hidden=true;
    const message=document.createElement('p');message.textContent=t('Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.','Google Analytics 使用 Cookie 统计访问和工具使用，你可以在此停用统计。图片和文件名始终在本机处理。','Google Analytics は Cookie を使って訪問数とツールの利用状況を測定します。ここで解析を無効にできます。画像とファイル名は端末内で処理されます。','Google Analytics는 쿠키를 사용하여 방문과 도구 사용을 측정합니다. 여기에서 분석을 끌 수 있습니다. 이미지와 파일 이름은 기기 안에서만 처리됩니다.');panel.append(message);
    const pvuvNotice = {
      en: 'PVUV measures visits without cookies. Your choice applies to PVUV on the next page load.',
      'zh-CN': 'PVUV 不使用 Cookie 统计访问。你的选择会在下次加载页面时应用到 PVUV。',
      'zh-TW': 'PVUV 不使用 Cookie 統計訪問。你的選擇會在下次載入頁面時套用至 PVUV。',
      ja: 'PVUV は Cookie を使わずに訪問を測定します。設定は次回のページ読み込みから反映されます。',
      ko: 'PVUV는 쿠키 없이 방문을 집계합니다. 선택 사항은 다음 페이지를 불러올 때 PVUV에 적용됩니다.',
      es: 'PVUV mide las visitas sin cookies. Tu elección se aplica a PVUV la próxima vez que se cargue una página.',
      fr: 'PVUV mesure les visites sans cookies. Votre choix s’applique à PVUV au prochain chargement de page.',
      de: 'PVUV misst Besuche ohne Cookies. Ihre Auswahl gilt für PVUV ab dem nächsten Laden einer Seite.',
      pt: 'O PVUV mede as visitas sem cookies. A sua escolha aplica-se ao PVUV no próximo carregamento de página.',
      ru: 'PVUV считает посещения без файлов cookie. Ваш выбор вступит в силу для PVUV при следующей загрузке страницы.',
      th: 'PVUV วัดจำนวนการเข้าชมโดยไม่ใช้คุกกี้ ตัวเลือกของคุณจะมีผลกับ PVUV เมื่อโหลดหน้าเว็บครั้งถัดไป'
    };
    const trafficMessage = document.createElement('p');
    trafficMessage.textContent = pvuvNotice[lang];
    panel.append(trafficMessage);
    const actions=document.createElement('div');actions.className='analytics-actions';
    const reject=document.createElement('button');reject.type='button';reject.textContent=t('Turn off analytics','停用统计','解析を無効にする','분석 끄기');reject.onclick=()=>apply('denied');
    const accept=document.createElement('button');accept.type='button';accept.textContent=t('Turn on analytics','启用统计','解析を有効にする','분석 켜기');accept.onclick=()=>apply('granted');
    const privacy=document.createElement('a');privacy.href='/privacy/';privacy.textContent=t('Privacy details','隐私详情','プライバシーの詳細','개인정보 처리 안내');
    actions.append(reject,accept,privacy);panel.append(actions);footer.append(panel);
    button.onclick=()=>{panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){panel.scrollIntoView({block:'nearest'});reject.focus();}};
    // The owner chose automatic measurement without a prompt; never override a saved opt-out.
    choice = readChoice();
    if (choice === 'denied') {
      disable();
    } else {
      enable();
      loadTrafficStats();
    }
  }
  window.addEventListener('storage',e=>{if(e.key===KEY)apply(readChoice(),false);});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
