import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadDb, saveDb, emptyDb } from '../server/store';
import { TEMPLATES, ceremonyFromTemplate } from '../server/templates';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'toren-')); });

describe('store', () => {
  it('dosya yoksa boş veritabanı döner', () => {
    expect(loadDb(dir)).toEqual(emptyDb());
  });
  it('bozuk JSON dosyasında çökmeden boş döner ve bozuk dosyayı yedekler', () => {
    writeFileSync(join(dir, 'db.json'), '{ bozuk');
    expect(loadDb(dir)).toEqual(emptyDb());
    expect(readdirSync(dir).some(f => f.startsWith('db.bozuk-'))).toBe(true);
  });
  it('kayıt başarısız olursa çökmez, false döner', () => {
    mkdirSync(join(dir, 'db.json')); // db.json bir klasör → yazılamaz
    expect(saveDb(dir, emptyDb())).toBe(false);
  });
  it('geçerli JSON ama bozuk şekil normalize edilir', () => {
    writeFileSync(join(dir, 'db.json'), JSON.stringify({ ceremonies: [{}, { id: 'a', name: 'A', items: [] }], settings: { master: 'x' } }));
    const db = loadDb(dir);
    expect(db.ceremonies.map(c => c.id)).toEqual(['a']);
    expect(db.settings.master).toBe(1);
  });
  it('kaydedilen tören tekrar okunur', () => {
    const db = emptyDb();
    db.ceremonies.push(ceremonyFromTemplate(TEMPLATES[0], 'Deneme'));
    db.activeId = db.ceremonies[0].id;
    saveDb(dir, db);
    const back = loadDb(dir);
    expect(back.ceremonies[0].name).toBe('Deneme');
    expect(back.activeId).toBe(db.activeId);
  });
});

describe('templates', () => {
  it('en az 11 şablon var ve 10 Kasım 09:05 tetikli', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(11);
    const t = TEMPLATES.find(x => x.id === '10-kasim')!;
    expect(t.items.some(i => i.type === 'silence' && i.trigger?.time === '09:05')).toBe(true);
  });
  it('şablondan tören oluşturunca her öğeye benzersiz id verilir', () => {
    const c = ceremonyFromTemplate(TEMPLATES.find(x => x.id === '29-ekim')!);
    const ids = new Set(c.items.map(i => i.id));
    expect(ids.size).toBe(c.items.length);
    expect(c.items.length).toBeGreaterThan(3);
  });
});
