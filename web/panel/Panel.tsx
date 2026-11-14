import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CaretDown, ProjectorScreen, DeviceMobile, SkipForward, SkipBack, Stop, Square, SpeakerSlash, SpeakerHigh, Star,
  FolderOpen, Copy, PencilSimple, Trash, Plus, Alarm, WifiSlash, MusicNotes, CheckCircle,
} from '@phosphor-icons/react';
import type { Command, ItemType } from '../../shared/types';
import { useLink } from '../lib/link';
import { api, uploadFiles } from '../lib/api';
import { defaultItem } from '../../server/policy';
import { btn, Kbd, Confirm, Modal } from '../ui/kit';
import { FlowList } from './FlowList';
import { ProgramMonitor, NextMonitor } from './Monitors';
import { Inspector } from './Inspector';
import { MediaDrawer } from './MediaDrawer';
import { NewCeremonyDialog, RenameDialog, PhoneDialog } from './Dialogs';

type DialogKind = null | 'new' | 'rename' | 'delete' | 'phone' | 'deleteItem';

export function Panel() {
  const { sync, send, status, error } = useLink('panel');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'error' | 'ok'; at: number } | null>(null);
  const [upload, setUpload] = useState<{ names: string; p: number } | null>(null);
  const [announce, setAnnounce] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  const showError = useCallback((msg: string) => setToast({ msg, kind: 'error', at: Date.now() }), []);
  const showOk = useCallback((msg: string) => setToast({ msg, kind: 'ok', at: Date.now() }), []);
  useEffect(() => { if (error) showError(error.message); }, [error, showError]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

  const live = sync?.live;
  const ceremony = sync?.ceremony;
  const media = sync?.media ?? [];
  const mediaMap = useMemo(() => new Map(media.map(m => [m.id, m])), [media]);
  const logo = ceremony?.logoMediaId ? mediaMap.get(ceremony.logoMediaId) : undefined;
  const editing = live?.mode === 'edit';

  // Ekran okuyucu: oynayan öğe değişince duyur
  const curTitle = live && ceremony && live.playing ? ceremony.items[live.index]?.title : undefined;
  useEffect(() => { if (curTitle) setAnnounce(`${curTitle} başladı`); }, [live?.cue, curTitle]);

  // Klavye kısayolları
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el instanceof Element && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const map: Record<string, Command> = { ' ': { type: 'next' }, b: { type: 'black' }, m: { type: 'mute' }, l: { type: 'logo' }, escape: { type: 'stop' } };
      const cmd = map[e.key.toLowerCase()];
      if (!cmd) return;
      if (e.key === ' ' && el instanceof HTMLButtonElement) return; // boşluk odaktaki düğmeye basar
      e.preventDefault();
      send(cmd);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [send]);

  // Menü dışına tıklayınca kapat
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menu]);

  const doUpload = useCallback(async (files: File[], target: { at?: number; assignTo?: string } = {}) => {
    if (!files.length) return;
    if (target.at !== undefined && live?.mode === 'live') { showError('Canlı modda öğe eklenemez. Önce Düzenleme moduna geçin.'); return; }
    setUpload({ names: files.length === 1 ? files[0].name : `${files.length} dosya`, p: 0 });
    try {
      const r = await uploadFiles(files, p => setUpload(u => (u ? { ...u, p } : u)));
      if (r.rejected.length) showError(`Desteklenmeyen dosya: ${r.rejected.join(', ')}. Video, ses ya da görsel bırakın.`);
      if (target.assignTo && r.created[0]) {
        send({ type: 'updateItem', id: target.assignTo, patch: { mediaId: r.created[0].id } });
      } else if (target.at !== undefined) {
        r.created.forEach((c, i) => {
          const title = c.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
          send({ type: 'addItem', item: { ...defaultItem(c.kind, title), mediaId: c.id }, at: target.at! + i });
        });
      }
      if (r.created.length) showOk(`${r.created.length} dosya eklendi. Ses seviyesi ölçülüyor.`);
    } catch (e: any) { showError(e.message); }
    finally { setUpload(null); }
  }, [live?.mode, send, showError, showOk]);

  const openStage = async () => {
    try { await api('/api/sahne/ac', 'POST'); showOk('Sahne projeksiyonda açılıyor…'); }
    catch {
      const w = window.open('/sahne', 'toren-sahne', 'popup,width=1280,height=720');
      if (w) showOk('Sahne penceresini projeksiyon ekranına sürükleyip F11 ile tam ekran yapın.');
      else showError('Sahne penceresi açılamadı. Açılır pencere engelini kaldırın.');
    }
  };

  const activate = (id: string) => api(`/api/ceremonies/${id}/activate`, 'POST').then(() => setSelectedId(null)).catch(e => showError(e.message));

  if (!sync || !live || !ceremony) {
    return (
      <div className="flex h-full items-center justify-center text-toz" aria-busy="true">
        {status === 'closed' ? 'Sunucuya bağlanılamıyor. Baslat.bat ile programı açın.' : 'Bağlanıyor…'}
      </div>
    );
  }

  const selIndex = ceremony.items.findIndex(i => i.id === selectedId);
  const selected = selIndex >= 0 ? ceremony.items[selIndex] : null;
  const nextItem = ceremony.items[live.playing || live.index >= 0 ? live.index + 1 : 0] ?? null;
  const warnItem = live.warn ? ceremony.items.find(i => i.id === live.warn!.itemId) : undefined;
  const missedItem = live.missed ? ceremony.items.find(i => i.id === live.missed) : undefined;
  const addItem = (type: ItemType) => {
    const at = selIndex >= 0 ? selIndex + 1 : ceremony.items.length;
    const it = defaultItem(type);
    send({ type: 'addItem', item: it, at });
    setSelectedId(it.id);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="h-1 bg-al" aria-hidden="true" />
      {/* Üst çubuk */}
      <header className="flex flex-wrap items-center gap-3 border-b border-cizgi/60 bg-kursu px-4 py-2">
        <div className="relative" ref={menuRef}>
          <button className="flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-left hover:bg-perde" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-haspopup="menu" aria-label={`Tören: ${ceremony.name}. Tören menüsünü aç`}>
            <span className="flex flex-col leading-tight">
              <span className="text-[13px] text-toz">Tören</span>
              <span className="baslik max-w-[38vw] truncate text-lg font-semibold">{ceremony.name}</span>
            </span>
            <CaretDown size={16} className="text-toz" aria-hidden="true" />
          </button>
          {menu && (
            <div role="menu" className="absolute left-0 z-30 mt-2 w-80 rounded-xl border border-cizgi bg-kursu p-2 shadow-2xl" onKeyDown={e => e.key === 'Escape' && setMenu(false)}>
              <p className="px-2 pb-1 text-[13px] text-toz">Kayıtlı törenler</p>
              <div className="max-h-64 overflow-y-auto">
                {sync.ceremonies.map(c => (
                  <button key={c.id} role="menuitem" disabled={!editing && c.id !== ceremony.id} onClick={() => { setMenu(false); if (c.id !== ceremony.id) activate(c.id); }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-perde disabled:opacity-40 ${c.id === ceremony.id ? 'text-yayin' : ''}`}>
                    {c.id === ceremony.id ? <CheckCircle size={18} weight="fill" aria-hidden="true" /> : <FolderOpen size={18} className="text-toz" aria-hidden="true" />}
                    <span className="truncate">{c.name}</span>
                  </button>
                ))}
              </div>
              <div className="mt-1 border-t border-cizgi/60 pt-1">
                {[
                  { icon: Plus, label: 'Yeni tören (şablondan)', on: () => setDialog('new'), dis: !editing },
                  { icon: Copy, label: 'Bu töreni kopyala', on: () => api(`/api/ceremonies/${ceremony.id}/duplicate`, 'POST').then(() => showOk('Tören kopyalandı. Menüden açabilirsiniz.')).catch(e => showError(e.message)), dis: false },
                  { icon: PencilSimple, label: 'Yeniden adlandır', on: () => setDialog('rename'), dis: false },
                  { icon: Trash, label: 'Bu töreni sil', on: () => setDialog('delete'), dis: !editing },
                ].map(a => (
                  <button key={a.label} role="menuitem" disabled={a.dis} onClick={() => { setMenu(false); a.on(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-perde disabled:opacity-40">
                    <a.icon size={18} className="text-toz" aria-hidden="true" /> {a.label}
                  </button>
                ))}
                {!editing && <p className="px-2 py-1 text-[13px] text-toz">Tören değiştirmek için Düzenleme moduna geçin.</p>}
              </div>
            </div>
          )}
        </div>

        <div role="radiogroup" aria-label="Çalışma modu" className="flex rounded-[10px] border border-cizgi/70 bg-gece p-1">
          {(['edit', 'live'] as const).map(m => (
            <button key={m} role="radio" aria-checked={live.mode === m} onClick={() => send({ type: 'mode', mode: m })}
              className={`min-h-9 rounded-lg px-4 text-[15px] font-semibold transition-colors ${live.mode === m ? (m === 'live' ? 'bg-yayin text-gece' : 'bg-perde text-isik') : 'text-toz hover:text-isik'}`}>
              {m === 'edit' ? 'Düzenleme' : 'Canlı'}
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {status !== 'open' && <span className="inline-flex items-center gap-1.5 text-tehlike"><WifiSlash size={18} aria-hidden="true" />Sunucu bağlantısı yok</span>}
          <button className={btn(live.stageOnline ? 'ghost' : 'amber')} onClick={openStage}>
            <ProjectorScreen size={20} aria-hidden="true" />
            {live.stageOnline ? <><span className="h-2 w-2 rounded-full bg-yayin" aria-hidden="true" />Sahne bağlı</> : 'Projeksiyonda aç'}
          </button>
          <button className={btn('ghost')} onClick={() => setDialog('phone')} aria-label={`Telefondan kumanda, bağlı telefon: ${live.remotes}`}>
            <DeviceMobile size={20} aria-hidden="true" /> Telefon <span className="sayac rounded-md bg-perde px-1.5 text-sm">{live.remotes}</span>
          </button>
        </div>
      </header>

      {live.warn && warnItem && (
        <div role="status" className="flex items-center gap-3 bg-amber px-4 py-2 font-semibold text-gece">
          <Alarm size={20} aria-hidden="true" /> {warnItem.title} <span className="sayac">{live.warn.secondsLeft} sn</span> sonra otomatik başlayacak
        </div>
      )}

      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(320px,400px)_1fr_minmax(300px,380px)]">
        <div className="flex min-h-0 flex-col border-r border-cizgi/60 bg-kursu/60">
          <FlowList
            items={ceremony.items} live={live} mediaMap={mediaMap} selectedId={selectedId}
            onSelect={id => setSelectedId(s => (s === id ? null : id))}
            onGoto={index => send({ type: 'goto', index })}
            onMove={(from, to) => send({ type: 'moveItem', from, to })}
            onAdd={addItem}
            onDropFiles={doUpload}
          />
        </div>

        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto p-6">
          <ProgramMonitor live={live} ceremony={ceremony} mediaMap={mediaMap} logo={logo} />
          <div className="grid gap-4 rounded-xl border border-cizgi/50 bg-kursu/60 p-4 sm:grid-cols-2">
            <label className="flex items-center gap-3">
              <SpeakerHigh size={20} className="shrink-0 text-toz" aria-hidden="true" />
              <span className="w-24 shrink-0 font-semibold">Ana ses</span>
              <input type="range" min={0} max={1} step={0.01} value={live.master} onChange={e => send({ type: 'master', value: Number(e.target.value) })} className="min-w-0 flex-1" aria-label="Ana ses seviyesi" />
              <span className="sayac w-12 text-right text-toz">%{Math.round(live.master * 100)}</span>
            </label>
            <label className="flex items-center gap-3">
              <MusicNotes size={20} className="shrink-0 text-toz" aria-hidden="true" />
              <span className="w-24 shrink-0 font-semibold">Fon müziği</span>
              <input type="range" min={0} max={1} step={0.01} value={live.bg} onChange={e => send({ type: 'bg', value: Number(e.target.value) })} className="min-w-0 flex-1" aria-label="Fon müziği seviyesi" />
              <span className="sayac w-12 text-right text-toz">%{Math.round(live.bg * 100)}</span>
            </label>
            {ceremony.bgPlaylist.length === 0 && (
              <p className="text-sm text-toz sm:col-span-2">Fon müziği listesi boş. <button className="text-secili underline underline-offset-2" onClick={() => setDrawer(true)}>Medya kütüphanesinden</button> ekleyebilirsiniz.</p>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto border-l border-cizgi/60 bg-kursu/60 p-5">
          <NextMonitor item={nextItem} ceremony={ceremony} mediaMap={mediaMap} logo={logo} />
          <button className={btn('primary', 'min-h-16 text-xl')} onClick={() => send({ type: 'next' })} disabled={!ceremony.items.length}>
            <SkipForward size={24} weight="fill" aria-hidden="true" /> {live.index < 0 ? 'Töreni başlat' : 'Sonraki'} <Kbd>Boşluk</Kbd>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button className={btn('quiet')} onClick={() => send({ type: 'prev' })} disabled={live.index <= 0}><SkipBack size={18} aria-hidden="true" /> Önceki</button>
            <button className={btn('quiet')} onClick={() => send({ type: 'stop' })} disabled={!live.playing}><Stop size={18} aria-hidden="true" /> Durdur <Kbd>Esc</Kbd></button>
          </div>
          {selected && (
            <div className="border-t border-cizgi/60 pt-5">
              <Inspector
                key={selected.id} item={selected} index={selIndex} media={media} editing={!!editing}
                onPatch={patch => send({ type: 'updateItem', id: selected.id, patch })}
                onDelete={() => setDialog('deleteItem')}
                onGoto={() => send({ type: 'goto', index: selIndex })}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}
          {!selected && (
            <p className="border-t border-cizgi/60 pt-5 text-sm text-toz">Bir öğenin ayarlarını görmek için akıştan seçin. Çift tıklayınca o öğe hemen başlar.</p>
          )}
        </div>
      </main>

      {/* Acil durum şeridi */}
      <footer className="flex flex-wrap items-center gap-2 border-t border-cizgi/60 bg-kursu px-4 py-3">
        {([
          { cmd: 'black', label: 'Siyah ekran', key: 'B', icon: Square, on: live.override === 'black' },
          { cmd: 'mute', label: live.muted ? 'Ses kapalı' : 'Sesi kes', key: 'M', icon: SpeakerSlash, on: live.muted },
          { cmd: 'logo', label: 'Logoya dön', key: 'L', icon: Star, on: live.override === 'logo' },
        ] as const).map(b => (
          <button key={b.cmd} aria-pressed={b.on} onClick={() => send({ type: b.cmd })}
            className={btn(b.on ? 'danger' : 'quiet', 'min-h-12 min-w-40')}>
            <b.icon size={20} weight={b.on ? 'fill' : 'regular'} aria-hidden="true" /> {b.label} <Kbd>{b.key}</Kbd>
          </button>
        ))}
        {upload && (
          <div className="ml-4 flex min-w-56 items-center gap-3 text-sm" role="status">
            <span className="truncate">{upload.names} yükleniyor</span>
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-perde"><span className="block h-full bg-secili" style={{ width: `${Math.round(upload.p * 100)}%` }} /></span>
          </div>
        )}
        <button className={btn('quiet', 'ml-auto min-h-12')} onClick={() => setDrawer(true)}><FolderOpen size={20} aria-hidden="true" /> Medya kütüphanesi <span className="sayac rounded-md bg-gece px-1.5 text-sm text-toz">{media.length}</span></button>
      </footer>

      <div className="sr-only" aria-live="polite">{announce}</div>
      {toast && (
        <div role={toast.kind === 'error' ? 'alert' : 'status'} className={`fixed bottom-24 left-1/2 z-50 max-w-lg -translate-x-1/2 rounded-xl px-4 py-3 font-semibold shadow-2xl ${toast.kind === 'error' ? 'bg-tehlike text-gece' : 'bg-perde text-isik ring-1 ring-cizgi'}`}>
          {toast.msg}
        </div>
      )}

      {drawer && <MediaDrawer media={media} ceremony={ceremony} editing={!!editing} onClose={() => setDrawer(false)} onUpload={f => doUpload(f)} onError={showError} />}
      {dialog === 'new' && <NewCeremonyDialog onClose={() => setDialog(null)} onCreated={() => { setSelectedId(null); showOk('Tören oluşturuldu.'); }} onError={showError} />}
      {dialog === 'rename' && <RenameDialog current={ceremony.name} onClose={() => setDialog(null)} onSave={name => api(`/api/ceremonies/${ceremony.id}`, 'PATCH', { name }).catch(e => showError(e.message))} />}
      {dialog === 'phone' && <PhoneDialog onClose={() => setDialog(null)} remotes={live.remotes} />}
      {dialog === 'delete' && (
        <Confirm title="Tören silinsin mi?" confirmLabel="Töreni sil" onClose={() => setDialog(null)}
          message={<><b className="text-isik">{ceremony.name}</b> ve akışı silinecek. Medya dosyaları kütüphanede kalır. Bu işlem geri alınamaz.</>}
          onConfirm={() => api(`/api/ceremonies/${ceremony.id}`, 'DELETE').then(() => setSelectedId(null)).catch(e => showError(e.message))} />
      )}
      {dialog === 'deleteItem' && selected && (
        <Confirm title="Öğe silinsin mi?" confirmLabel="Öğeyi sil" onClose={() => setDialog(null)}
          message={<><b className="text-isik">{selected.title}</b> akıştan kaldırılacak. Dosyası kütüphanede kalır.</>}
          onConfirm={() => { send({ type: 'removeItem', id: selected.id }); setSelectedId(null); }} />
      )}
      {missedItem && (
        <Modal title="Saatli başlatma kaçırıldı" onClose={() => send({ type: 'dismissMissed' })} backdropCloses={false}>
          <p className="text-toz"><b className="text-isik">{missedItem.title}</b> saat {missedItem.trigger?.time} için ayarlıydı ama o saat geçti. Şimdi başlatılsın mı?</p>
          <div className="mt-6 flex justify-end gap-3">
            <button className={btn('quiet')} onClick={() => send({ type: 'dismissMissed' })}>Başlatma</button>
            <button className={btn('primary')} onClick={() => send({ type: 'fire', itemId: missedItem.id })}>Şimdi başlat</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
