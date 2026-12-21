(() => {
  const languages = new Set(['ja', 'en', 'zh-CN']);
  const select = document.getElementById('settingsLanguage');
  const status = document.getElementById('translationStatus');
  const sourceText = new WeakMap();
  const ownChanges = new WeakSet();
  const pending = new Map();
  let language = 'ja';
  let busy = false;
  let timer;
  let translator = null;
  let translatorLanguage = '';
  const common = {
    'タイムライン': ['Timeline', '动态'], 'ホーム': ['Home', '首页'], '通知': ['Notifications', '通知'],
    'エリアマップ': ['Area map', '地区地图'], '旅の記録': ['Travel record', '旅行记录'],
    'ルート作成': ['Plan a route', '创建路线'], 'OKATRI物語': ['OKATRI Stories', 'OKATRI故事'],
    'アチーブメント図鑑': ['Achievements', '成就图鉴'], '検索': ['Search', '搜索'],
    'オカトリについて': ['About OKATRI', '关于OKATRI'], 'マイページ': ['My page', '个人页面'],
    '設定': ['Settings', '设置'], 'スポットを投稿': ['Post a place', '发布地点'],
    'プロフィール': ['Profile', '个人资料'], 'アカウント': ['Account', '账户'],
    '表示': ['Display', '显示'], 'アプリ情報': ['App info', '应用信息'],
    '表示言語': ['Language', '显示语言'], '投稿': ['Posts', '投稿'],
    '見つける': ['Discover', '发现'], '投稿を公開': ['Publish post', '发布投稿'],
    '変更を保存': ['Save changes', '保存更改'], 'ログイン': ['Log in', '登录'],
    'ログアウト': ['Log out', '退出登录'], 'キャンセル': ['Cancel', '取消'],
    '閉じる': ['Close', '关闭'], '編集': ['Edit', '编辑'], '削除': ['Delete', '删除']
  };
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem('okatri_translation_cache') || '{}'); } catch (_) {}
  const cacheKey = (text) => `${language}:${text}`;
  const chunksOf = text => text.match(/[\s\S]{1,450}/g) || [];
  const setStatus = (message) => { if (status) status.textContent = message; };
  function write(node, value) {
    if (node.nodeValue === value) return;
    ownChanges.add(node);
    node.nodeValue = value;
  }
  function dictionary(text) {
    const value = common[text];
    return value?.[language === 'en' ? 0 : 1];
  }
  function eligible(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest('script,style,noscript,textarea,select,option,svg,[contenteditable="true"],.notranslate,#translationStatus') || !parent.getClientRects().length) return false;
    const rect = parent.getBoundingClientRect();
    return rect.bottom >= -200 && rect.top <= window.innerHeight + 350;
  }
  function scan() {
    if (language === 'ja') return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!eligible(node)) continue;
      const original = sourceText.get(node) ?? node.nodeValue;
      if (!sourceText.has(node)) sourceText.set(node, original);
      const text = original.trim();
      if (!text || text.length > 3000 || !/[\p{L}\p{N}]/u.test(text)) continue;
      const translated = dictionary(text) || (chunksOf(text).every(chunk => cache[cacheKey(chunk)]) ? chunksOf(text).map(chunk => cache[cacheKey(chunk)]).join('') : null);
      if (translated) write(node, original.replace(text, translated));
      else pending.set(node, original);
    }
    processPending();
  }
  function scheduleScan() {
    clearTimeout(timer);
    timer = setTimeout(scan, 160);
  }
  async function translateBatch(texts) {
    const nativeTranslation = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.Translation;
    if (nativeTranslation) {
      const targetLanguage = language === 'zh-CN' ? 'zh' : language;
      const results = [];
      for (const item of texts) {
        const result = await nativeTranslation.translate({ text: item, sourceLanguage: 'ja', targetLanguage });
        if (typeof result?.text !== 'string') throw new Error('Invalid on-device translation response');
        results.push(result.text);
      }
      return results;
    }
    if ('Translator' in window) {
      try {
        if (translatorLanguage !== language) {
          const options = { sourceLanguage: 'ja', targetLanguage: language === 'en' ? 'en' : 'zh' };
          if (await window.Translator.availability(options) !== 'available') throw new Error('On-device language pack unavailable');
          translator = await window.Translator.create(options);
          translatorLanguage = language;
        }
        return await Promise.all(texts.map(text => translator.translate(text)));
      } catch (error) { console.warn('端末内翻訳を利用できません', error); }
    }
    throw new Error('On-device translation is unavailable');
  }
  async function processPending() {
    if (busy || language === 'ja' || !pending.size) return;
    busy = true;
    const activeLanguage = language;
    const entries = [];
    let size = 0;
    let segments = 0;
    for (const entry of pending) {
      const count = chunksOf(entry[1].trim()).length;
      if (entries.length && (segments + count > 60 || size + entry[1].length > 5500)) break;
      if (!entry[0].isConnected) { pending.delete(entry[0]); continue; }
      entries.push(entry);
      size += entry[1].length;
      segments += count;
    }
    entries.forEach(([node]) => pending.delete(node));
    const texts = [...new Set(entries.flatMap(([, original]) => chunksOf(original.trim())))];
    setStatus('翻訳中…');
    try {
      const translated = await translateBatch(texts);
      if (activeLanguage !== language) return;
      texts.forEach((text, index) => { cache[cacheKey(text)] = translated[index]; });
      const keys = Object.keys(cache);
      if (keys.length > 1800) keys.slice(0, keys.length - 1800).forEach(key => delete cache[key]);
      try { localStorage.setItem('okatri_translation_cache', JSON.stringify(cache)); } catch (_) {}
      entries.forEach(([node, original]) => {
        const text = original.trim();
        const result = chunksOf(text).map(chunk => cache[cacheKey(chunk)] || chunk).join('');
        if (node.isConnected && sourceText.get(node) === original) write(node, original.replace(text, result));
      });
      setStatus('');
    } catch (error) {
      console.warn('翻訳できませんでした', error);
      setStatus('この端末では自動翻訳を利用できません。原文を表示しています。');
    } finally {
      busy = false;
      if (pending.size) setTimeout(processPending, 1200);
    }
  }
  function setLanguage(next) {
    if (!languages.has(next)) return;
    language = next;
    document.documentElement.lang = next;
    select.value = next;
    try { localStorage.setItem('okatri_language', next); } catch (_) {}
    pending.clear();
    if (next === 'ja') {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (sourceText.has(node)) write(node, sourceText.get(node));
      }
      setStatus('');
    } else scheduleScan();
  }
  const observer = new MutationObserver(records => {
    let changed = false;
    for (const record of records) {
      if (record.type === 'characterData') {
        if (ownChanges.has(record.target)) { ownChanges.delete(record.target); continue; }
        sourceText.set(record.target, record.target.nodeValue);
      }
      changed = true;
    }
    if (changed && language !== 'ja') scheduleScan();
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
  window.addEventListener('scroll', scheduleScan, { passive: true });
  document.addEventListener('scroll', scheduleScan, { capture: true, passive: true });
  window.addEventListener('resize', scheduleScan);
  select.addEventListener('change', () => setLanguage(select.value));
  let stored = 'ja';
  try { stored = localStorage.getItem('okatri_language') || 'ja'; } catch (_) {}
  setLanguage(languages.has(stored) ? stored : 'ja');
  window.okatriSetLanguage = setLanguage;
})();
