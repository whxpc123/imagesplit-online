const storageKey = 'imagesplit:recent-cut:v1';
const splitFields = {
  grid: ['rows', 'columns'],
  horizontal: ['pieces'],
  vertical: ['pieces'],
  carousel: ['pieces', 'ratio'],
  pixels: ['tile-width', 'tile-height'],
  shapes: ['rows', 'columns', 'shape-group', 'shape-preset']
};

export function initSplitRecent(doc = document, storage = () => localStorage) {
  const section = doc.getElementById('split-recent');
  if (!section) return;

  const byId = id => doc.getElementById(id);
  const restore = byId('split-recent-restore');
  const clear = byId('split-recent-clear');
  const notice = byId('split-recent-status');
  const modeControl = byId('mode');

  function readSettings(record) {
    if (!record || !Object.hasOwn(splitFields, record.mode)) return null;
    const settings = {};
    for (const id of [...splitFields[record.mode], 'format', 'quality']) {
      const input = byId(id);
      const value = record.settings?.[id];
      if (typeof value !== 'string' || !input) return null;
      if (input.options) {
        if (!Array.from(input.options).some(option => option.value === value)) return null;
      } else {
        const number = Number(value);
        const max = id === 'pieces' ? (record.mode === 'carousel' ? 20 : 200) : Number(input.max);
        if (!value || !Number.isInteger(number) || number < Number(input.min) || number > max) return null;
      }
      settings[id] = value;
    }
    return {mode: record.mode, settings};
  }

  let latest = null;
  try {
    latest = readSettings(JSON.parse(storage().getItem(storageKey)));
  } catch {
    // A stopped or unavailable storage backend must leave the tool usable.
  }
  section.hidden = !latest;

  doc.addEventListener('imagesplit:task', event => {
    const {tool, name, mode} = event.detail || {};
    if (tool !== 'split' || name !== 'export_requested' || !Object.hasOwn(splitFields, mode)) return;
    // An applied crop belongs to this source image, so don't save a partial preset.
    if (byId('applied-crop')?.hidden === false) return;
    const ids = [...splitFields[mode], 'format', 'quality'];
    const record = readSettings({mode, settings: Object.fromEntries(ids.map(id => [id, byId(id)?.value]))});
    if (!record) return;
    try {
      storage().setItem(storageKey, JSON.stringify(record));
      latest = record;
      section.hidden = false;
    } catch {
      // Don't promise to restore settings if they couldn't be saved.
    }
  });

  restore.addEventListener('click', () => {
    if (!latest) return;
    const button = doc.querySelector(`[data-mode="${latest.mode}"]`);
    if (!button || button.disabled) return;
    button.click();
    if (modeControl.value !== latest.mode) return;
    for (const [id, value] of Object.entries(latest.settings)) {
      const input = byId(id);
      input.value = value;
      if (id === 'shape-group') input.dispatchEvent(new Event('change', {bubbles: true}));
    }
    byId('settings').dispatchEvent(new Event('input', {bubbles: true}));
    notice.textContent = restore.dataset.restored;
  });

  clear.addEventListener('click', () => {
    try {
      storage().removeItem(storageKey);
    } catch {
      notice.textContent = clear.dataset.unavailable;
      return;
    }
    latest = null;
    notice.textContent = '';
    section.hidden = true;
  });
}

if (typeof document !== 'undefined') initSplitRecent();
