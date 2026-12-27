const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const siteUrl = process.env.EXPORTER_SITE_URL;
const scriptsReady = (async () => {
  async function read(filename) {
    if (!siteUrl) return fs.readFileSync(path.join(root, filename.split(/[?#]/)[0]), 'utf8');
    const response = await fetch(new URL(filename, siteUrl), { cache: 'no-store' });
    assert.ok(response.ok, `Failed to load ${response.url}: ${response.status}`);
    return response.text();
  }
  const html = await read('index.html');
  return Promise.all([...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .map(match => {
      const src = match[1].match(/\bsrc=["']([^"']+)["']/i);
      return src ? read(src[1]) : match[2];
    }));
})();

// Run the distributed scripts through folder selection and CSV download.
async function exportCsv(saveData, tables = {}, mode = 'fileList') {
  function element() {
    return {
      listeners: {}, style: {}, classList: { add() {} },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      appendChild() {}, click() {}, remove() {}
    };
  }
  const elements = Object.fromEntries(
    ['chooseFolderBtn', 'exportBtn', 'folderInput', 'log'].map(id => [id, element()])
  );
  const effects = tables.effects || Object.fromEntries(
    [1407, 1110, 2105].map(id => [id, { EffectID: id, EffectName: `Effect ${id}` }])
  );
  const modules = tables.modules || {};
  const files = Object.entries({
    'ModEffectTable.json': effects,
    'ModTable.json': modules,
    'ModulesSaveData.json': saveData
  }).map(([name, data]) => ({
    name, webkitRelativePath: `ZDPS/Data/${name}`,
    async text() { return JSON.stringify(data); }
  }));
  const location = { protocol: 'https:', hostname: 'airknightjp.github.io' };
  const window = { location };
  if (mode === 'directoryPicker') {
    window.showDirectoryPicker = async () => ({
      async getDirectoryHandle(name) {
        assert.equal(name, 'Data');
        return {
          async getFileHandle(name) {
            return { async getFile() { return files.find(file => file.name === name); } };
          }
        };
      }
    });
  }
  let download;
  const context = vm.createContext({
    window, location, atob, TextDecoder, Uint8Array, Blob,
    document: {
      readyState: 'complete', body: element(), documentElement: element(),
      getElementById(id) { return elements[id] || null; },
      createElement: element,
      querySelectorAll() { return []; }
    },
    URL: {
      createObjectURL(blob) { download = blob; return 'blob:test'; },
      revokeObjectURL() {}
    }
  });
  for (const script of await scriptsReady) vm.runInContext(script, context, { timeout: 1000 });
  if (mode === 'directoryPicker') {
    await elements.chooseFolderBtn.listeners.click();
  } else {
    elements.folderInput.files = files;
    elements.folderInput.listeners.change();
  }
  await elements.exportBtn.listeners.click();
  assert.ok(download, elements.log.textContent || 'No CSV download');
  return (await download.text()).replace(/^\uFEFF/, '');
}

function fixture(parts, levels, legacyValues) {
  const item = { Uuid: 42, ConfigId: 5500102, ModNewAttr: { ModParts: parts } };
  if (levels !== undefined) item.ModPartLevel = { Levels: levels };
  return {
    ModulesPackage: { Items: { 42: item } },
    Mod: { ModInfos: legacyValues === undefined ? {} : { 42: { Uuid: 42, InitLinkNums: legacyValues } } }
  };
}

const cases = [
  ['matches new values by effect ID rather than dictionary order',
    fixture([1407, 1110], { 1110: 3, 1407: 10 }), ['10', '3', '']],
  ['prefers new values when both formats exist',
    fixture([1407, 1110], { 1110: 3, 1407: 10 }, [1, 2]), ['10', '3', '']],
  ['continues to export legacy saves',
    fixture([1407, 1110, 2105], undefined, [4, 8, 2]), ['4', '8', '2']],
  ['falls back to legacy values for individual missing new entries',
    fixture([1407, 1110, 2105], { 1407: 10, 1110: null }, [1, 7, 2]), ['10', '7', '2']],
  ['preserves zero in both formats',
    fixture([1407, 1110], { 1407: 0 }, [9, 0]), ['0', '0', '']],
  ['leaves unavailable values blank',
    fixture([1407, 1110], {}), ['', '', '']],
  ['leaves unused effect columns blank',
    fixture([2105], { 2105: 5 }), ['5', '', '']]
];

for (const [name, saveData, expected] of cases) {
  test(name, async () => {
    const lines = (await exportCsv(saveData)).split('\r\n');
    assert.equal(lines.length, 2);
    const cells = lines[1].split(',');
    assert.equal(cells.length, 8);
    assert.deepEqual([cells[3], cells[5], cells[7]], expected);
    const parts = saveData.ModulesPackage.Items[42].ModNewAttr.ModParts;
    assert.deepEqual([cells[2], cells[4], cells[6]],
      [0, 1, 2].map(index => parts[index] === undefined ? '' : `Effect ${parts[index]}`));
  });
}

test('exports new saves through the directory picker', async () => {
  const csv = await exportCsv(fixture([1407, 1110], { 1110: 3, 1407: 10 }), {}, 'directoryPicker');
  const cells = csv.split('\r\n')[1].split(',');
  assert.deepEqual([cells[3], cells[5], cells[7]], ['10', '3', '']);
});

test('exports every value from a local ZDPS save', { skip: !process.env.ZDPS_DATA_DIR }, async () => {
  const read = name => JSON.parse(fs.readFileSync(path.join(process.env.ZDPS_DATA_DIR, name), 'utf8').replace(/^\uFEFF/, ''));
  const saveData = read('ModulesSaveData.json');
  const csv = await exportCsv(saveData, {
    effects: read('ModEffectTable.json'), modules: read('ModTable.json')
  });
  const lines = csv.split('\r\n');
  const items = saveData.ModulesPackage.Items;
  assert.equal(lines.length - 1, Object.keys(items).length);
  const seen = new Set();
  let effectCount = 0;
  for (const line of lines.slice(1)) {
    const cells = line.split(',');
    assert.equal(cells.length, 8);
    assert.ok(!seen.has(cells[0]), `Duplicate module ${cells[0]}`);
    seen.add(cells[0]);
    const item = items[cells[0]];
    assert.ok(item, `Unexpected module ${cells[0]}`);
    for (let index = 0; index < 3; index++) {
      const id = item.ModNewAttr.ModParts[index];
      if (id === undefined) {
        assert.equal(cells[2 + index * 2], '');
        assert.equal(cells[3 + index * 2], '');
      } else {
        assert.equal(cells[3 + index * 2], String(item.ModPartLevel.Levels[id]), `Module ${cells[0]}, effect ${id}`);
        effectCount++;
      }
    }
  }
  console.log(`Verified ${seen.size} modules and ${effectCount} effect values.`);
});
