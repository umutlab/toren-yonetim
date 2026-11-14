import { useEffect, useState } from 'react';
import { Trash, Play, X } from '@phosphor-icons/react';
import type { BgMode, Item, Media } from '../../shared/types';
import { Field, btn, inputCls } from '../ui/kit';
import { NEEDS_MEDIA, fmt } from '../lib/format';
import { TYPE_LABEL, bgPolicy } from '../../server/policy';

interface Props {
  item: Item;
  index: number;
  media: Media[];
  editing: boolean;
  onPatch: (patch: Partial<Omit<Item, 'id'>>) => void;
  onDelete: () => void;
  onGoto: () => void;
  onClose: () => void;
}

/** Metin alanları yazarken değil, alandan çıkınca/Enter'da kaydedilir. */
function TextInput({ id, value, onCommit, placeholder }: { id: string; value: string; onCommit: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input id={id} className={inputCls} value={v} placeholder={placeholder}
      onChange={e => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

export function Inspector({ item, index, media, editing, onPatch, onDelete, onGoto, onClose }: Props) {
  const m = item.mediaId ? media.find(x => x.id === item.mediaId) : undefined;
  const needs = NEEDS_MEDIA[item.type];
  const choices = media.filter(x => x.status !== 'error' && (needs === 'av' ? x.kind !== 'image' : x.kind === needs || (item.type === 'silence' && x.kind === 'audio')));
  const timed = ['countdown', 'wait', 'silence', 'image'].includes(item.type);
  const av = ['video', 'audio', 'anthem', 'silence'].includes(item.type);
  const forcedStop = item.type === 'anthem' || item.type === 'silence';
  const id = (k: string) => `ins-${item.id}-${k}`;

  return (
    <section aria-label="Öğe ayarları" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{index + 1}. öğe · {TYPE_LABEL[item.type]}</h2>
        <button className={btn('ghost', 'min-w-11 px-0')} onClick={onClose} aria-label="Ayarları kapat"><X size={18} /></button>
      </div>

      <Field label="Başlık" htmlFor={id('t')}>
        <TextInput id={id('t')} value={item.title} onCommit={title => onPatch({ title: title || TYPE_LABEL[item.type] })} />
      </Field>
      {['text', 'silence', 'countdown'].includes(item.type) && (
        <Field label={item.type === 'text' ? 'Alt yazı (ör. konuşmacı adı)' : 'Alt yazı'} htmlFor={id('s')}>
          <TextInput id={id('s')} value={item.subtitle ?? ''} onCommit={subtitle => onPatch({ subtitle: subtitle || undefined })} placeholder="İsteğe bağlı" />
        </Field>
      )}

      {(needs || item.type === 'silence') && (
        <Field label={item.type === 'silence' ? 'Siren / ses dosyası' : 'Dosya'} htmlFor={id('m')}
          hint={m ? <>{m.originalName}{m.durationSec ? ` · ${fmt(m.durationSec)}` : ''}</> : 'Listeden seçin ya da dosyayı soldaki öğenin üstüne bırakın.'}>
          <select id={id('m')} className={inputCls} value={item.mediaId ?? ''} onChange={e => onPatch({ mediaId: e.target.value || undefined })}>
            <option value="">Dosya yok</option>
            {choices.map(c => <option key={c.id} value={c.id}>{c.originalName}</option>)}
          </select>
        </Field>
      )}

      {timed && (
        <Field label="Süre (saniye)" htmlFor={id('d')} hint={item.type === 'image' ? 'Boş bırakılırsa siz geçene kadar ekranda kalır.' : undefined}>
          <input id={id('d')} type="number" min={1} max={36000} className={inputCls} value={item.durationSec ?? ''}
            onChange={e => onPatch({ durationSec: e.target.value ? Math.max(1, Number(e.target.value)) : undefined })} />
        </Field>
      )}

      {av && m && (
        <div className="rounded-xl border border-cizgi/60 bg-gece/50 p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">Ses seviyesi</span>
            <span className="sayac text-toz">
              {m.status === 'ready' ? (m.lufs != null ? `Otomatik ${m.gainDb >= 0 ? '+' : ''}${m.gainDb} dB` : 'Ölçülemedi') : 'Ölçülüyor…'}
            </span>
          </div>
          <label htmlFor={id('g')} className="mt-2 flex items-center gap-3 text-sm text-toz">
            Elle ayar
            <input id={id('g')} type="range" min={-12} max={12} step={0.5} value={item.gainOffsetDb} className="flex-1"
              onChange={e => onPatch({ gainOffsetDb: Number(e.target.value) })} />
            <span className="sayac w-14 text-right text-isik">{item.gainOffsetDb > 0 ? '+' : ''}{item.gainOffsetDb} dB</span>
          </label>
        </div>
      )}

      {av && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Yumuşak giriş (ms)" htmlFor={id('fi')}>
            <input id={id('fi')} type="number" min={0} max={5000} step={100} className={inputCls} value={item.fadeInMs} onChange={e => onPatch({ fadeInMs: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field label="Yumuşak çıkış (ms)" htmlFor={id('fo')}>
            <input id={id('fo')} type="number" min={0} max={5000} step={100} className={inputCls} value={item.fadeOutMs} onChange={e => onPatch({ fadeOutMs: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {(item.type === 'video' || item.type === 'audio') && (
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-yayin" checked={item.loop} onChange={e => onPatch({ loop: e.target.checked })} /> Başa sarıp tekrarla</label>
        )}
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-yayin" checked={item.autoNext} onChange={e => onPatch({ autoNext: e.target.checked })} /> Bitince sonraki öğeye geç</label>
      </div>

      <div className="rounded-xl border border-cizgi/60 bg-gece/50 p-3">
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-amber" checked={!!item.trigger} onChange={e => onPatch({ trigger: e.target.checked ? { time: '09:05' } : undefined })} />
          Belirli saatte otomatik başlat
        </label>
        {item.trigger && (
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Field label="Saat" htmlFor={id('tt')}>
              <input id={id('tt')} type="time" className={inputCls} value={item.trigger.time} onChange={e => e.target.value && onPatch({ trigger: { ...item.trigger!, time: e.target.value } })} />
            </Field>
            <Field label="Tarih" htmlFor={id('td')} hint="Boşsa her gün">
              <input id={id('td')} type="date" className={inputCls} value={item.trigger.date ?? ''} onChange={e => onPatch({ trigger: { ...item.trigger!, date: e.target.value || undefined } })} />
            </Field>
            <p className="col-span-2 text-[13px] text-toz">Yalnızca Canlı modda çalışır. Saat geçmişse otomatik başlamaz, size sorulur.</p>
          </div>
        )}
      </div>

      <Field label="Fon müziği bu öğede" htmlFor={id('bg')} hint={forcedStop ? 'İstiklal Marşı ve saygı duruşunda fon müziği her zaman durur.' : undefined}>
        <select id={id('bg')} className={inputCls} disabled={forcedStop} value={bgPolicy(item)} onChange={e => onPatch({ bg: e.target.value as BgMode })}>
          <option value="stop">Durur</option>
          <option value="duck">Kısılır</option>
          <option value="play">Çalmaya devam eder</option>
        </select>
      </Field>

      <div className="flex flex-wrap gap-2 border-t border-cizgi/50 pt-4">
        <button className={btn('quiet')} onClick={onGoto}><Play size={18} weight="fill" /> Şimdi başlat</button>
        {editing && <button className={btn('ghost', 'text-tehlike hover:text-tehlike')} onClick={onDelete}><Trash size={18} /> Öğeyi sil</button>}
      </div>
    </section>
  );
}
