'use strict';
// Archiv: angefangene und versendete Dokumente – gespeichert NUR auf diesem Handy (IndexedDB des Browsers).
const Archiv = (() => {
  const DB = 'bfm-archiv', ST = 'docs';
  let dbP = null;
  function db() {
    return dbP || (dbP = new Promise((ok, err) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { dbP = null; err(r.error || new Error('Archiv nicht verfügbar')); };
    }));
  }
  async function run(mode, fn) {
    const d = await db();
    return new Promise((ok, err) => {
      const t = d.transaction(ST, mode);
      const req = fn(t.objectStore(ST));
      t.oncomplete = () => ok(req ? req.result : undefined);
      t.onerror = () => err(t.error);
      t.onabort = () => err(t.error || new Error('Speichern abgebrochen (Speicher voll?)'));
    });
  }
  const put = (e) => run('readwrite', (s) => s.put(e));
  const get = (id) => run('readonly', (s) => s.get(id));
  const del = (id) => run('readwrite', (s) => s.delete(id));
  async function all() {
    const list = (await run('readonly', (s) => s.getAll())) || [];
    return list.sort((a, b) => (b.geaendert || 0) - (a.geaendert || 0));
  }
  async function delVersendet() {
    const list = await all();
    for (const e of list) if (e.status === 'versendet') await del(e.id);
  }
  return { put, get, del, all, delVersendet };
})();
