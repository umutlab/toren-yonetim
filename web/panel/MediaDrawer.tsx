import { useRef, useState } from 'react';
import { X, UploadSimple, Trash, MusicNotesPlus, MusicNotesMinus, Star, Shuffle } from '@phosphor-icons/react';
import type { Ceremony, Media } from '../../shared/types';
import { btn, Confirm } from '../ui/kit';
import { fmt, mediaUrl } from '../lib/format';
import { ItemIcon } from '../ui/icons';
import { api } from '../lib/api';

interface Props {
  media: Media[];
  ceremony: Ceremony;
  editing: boolean;
  onClose: () => void;
  onUpload: (files: File[]) => void;
  onError: (msg: string) => void;
}

const KIND_LABEL = { video: 'Video', audio: 'Ses', image: 'Görsel' } as const;

export function MediaDrawer({ media, ceremony, editing, onClose, onUpload, onError }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [del, setDel] = useState<Media | null>(null);
  const patch = (body: object) => api(`/api/ceremonies/${ceremony.id}`, 'PATCH', body).catch(e => onError(e.message));
  const inBg = (id: string) => ceremony.bgPlaylist.includes(id);
  const toggleBg = (id: string) => patch({ bgPlaylist: inBg(id) ? ceremony.bgPlaylist.filter(x => x !== id) : [...ceremony.bgPlaylist, id] });
  const sorted = [...media].sort((a, b) => b.addedAt - a.addedAt);
  const bgTracks = ceremony.bgPlaylist.map(id => media.find(m => m.id === id)).filter((m): m is Media => !!m);

  return (
    <aside aria-label="Medya kütüphanesi" className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-cizgi bg-kursu shadow-2xl"
      onDragOver={e => { if (Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault(); }}
      onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length) onUpload(Array.from(e.dataTransfer.files)); }}
      onKeyDown={e => e.key === 'Escape' && onClose()}>
      <div className="flex items-center justify-between border-b border-cizgi/60 p-4">
        <h2 className="text-xl font-semibold">Medya kütüphanesi</h2>
        <button className={btn('ghost', 'min-w-11 px-0')} onClick={onClose} aria-label="Kütüphaneyi kapat" autoFocus><X size={20} /></button>
      </div>

      <div className="flex flex-col gap-3 border-b border-cizgi/60 p-4">
        <input ref={fileRef} type="file" multiple hidden accept="video/*,audio/*,image/*,.mov,.mkv,.avi,.wma" onChange={e => { if (e.target.files?.length) onUpload(Array.from(e.target.files)); e.target.value = ''; }} />
        <button className={btn('primary')} onClick={() => fileRef.current?.click()}><UploadSimple size={18} /> Dosya ekle</button>
        <p className="text-sm text-toz">Dosyaları bu panele de sürükleyebilirsiniz. Telefon videoları gerekirse otomatik dönüştürülür.</p>
      </div>

      <div className="border-b border-cizgi/60 p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Fon müziği listesi</h3>
          <label className="flex min-h-11 items-center gap-2 text-sm text-toz">
            <Shuffle size={16} aria-hidden="true" /> Karışık çal
            <input type="checkbox" className="h-5 w-5 accent-yayin" checked={ceremony.bgShuffle} onChange={e => patch({ bgShuffle: e.target.checked })} />
          </label>
        </div>
        {bgTracks.length === 0 ? (
          <p className="mt-1 text-sm text-toz">Liste boş. Bir ses dosyasının yanındaki nota simgesiyle ekleyin.</p>
        ) : (
          <ol className="mt-2 flex flex-col gap-1 text-sm">
            {bgTracks.map((m, i) => (
              <li key={m.id} className="flex items-center gap-2"><span className="sayac w-5 text-toz">{i + 1}</span><span className="truncate">{m.originalName}</span></li>
            ))}
          </ol>
        )}
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {sorted.length === 0 && <li className="p-6 text-center text-toz">Henüz dosya yok. Tören için video, müzik ve görselleri ekleyerek başlayın.</li>}
        {sorted.map(m => (
          <li key={m.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-perde/60">
            <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black">
              {m.thumb ? <img src={mediaUrl(m.thumb)} alt="" className="h-full w-full object-cover" /> : <ItemIcon type={m.kind} className="text-toz" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{m.originalName}</span>
              <span className="sayac block text-[13px] text-toz">
                {KIND_LABEL[m.kind]}
                {m.durationSec ? ` · ${fmt(m.durationSec)}` : ''}
                {m.status === 'ready' && m.kind !== 'image' && m.lufs != null ? ` · ${m.gainDb >= 0 ? '+' : ''}${m.gainDb} dB` : ''}
                {m.status === 'analyzing' && <span className="text-secili"> · Analiz ediliyor…</span>}
                {m.status === 'converting' && <span className="text-secili"> · Dönüştürülüyor %{Math.round((m.progress ?? 0) * 100)}</span>}
                {m.status === 'error' && <span className="text-tehlike"> · {m.error ?? 'Hata'}</span>}
              </span>
            </span>
            {m.kind !== 'image' ? (
              <button className={btn('ghost', `min-w-11 px-0 ${inBg(m.id) ? 'text-yayin' : ''}`)} onClick={() => toggleBg(m.id)} aria-pressed={inBg(m.id)} aria-label={inBg(m.id) ? `${m.originalName} fon listesinden çıkar` : `${m.originalName} fon listesine ekle`}>
                {inBg(m.id) ? <MusicNotesMinus size={20} /> : <MusicNotesPlus size={20} />}
              </button>
            ) : (
              <button className={btn('ghost', `min-w-11 px-0 ${ceremony.logoMediaId === m.id ? 'text-amber' : ''}`)} onClick={() => patch({ logoMediaId: ceremony.logoMediaId === m.id ? null : m.id })} aria-pressed={ceremony.logoMediaId === m.id} aria-label={`${m.originalName} tören logosu yap`}>
                <Star size={20} weight={ceremony.logoMediaId === m.id ? 'fill' : 'regular'} />
              </button>
            )}
            {editing && (
              <button className={btn('ghost', 'min-w-11 px-0 hover:text-tehlike')} onClick={() => setDel(m)} aria-label={`${m.originalName} sil`}><Trash size={20} /></button>
            )}
          </li>
        ))}
      </ul>

      {del && (
        <Confirm title="Dosya silinsin mi?" confirmLabel="Dosyayı sil" onClose={() => setDel(null)}
          message={<><b className="text-isik">{del.originalName}</b> bilgisayardan silinecek. Bu dosyayı kullanan öğeler “dosya bekleniyor” olarak kalır. Bu işlem geri alınamaz.</>}
          onConfirm={() => api(`/api/media/${del.id}`, 'DELETE').catch(e => onError(e.message))} />
      )}
    </aside>
  );
}
