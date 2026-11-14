import type { Ceremony, Item, LiveState, Media } from '../../shared/types';
import { StaticVisual } from '../ui/Visual';
import { fmt, itemDuration } from '../lib/format';
import { ItemIcon } from '../ui/icons';
import { TYPE_LABEL } from '../../server/policy';

interface Common { ceremony: Ceremony; mediaMap: Map<string, Media>; logo?: Media }

/** Projeksiyonda şu an görünenin önizlemesi — yayın stüdyosu tally çerçevesiyle. */
export function ProgramMonitor({ live, ceremony, mediaMap, logo }: Common & { live: LiveState }) {
  const item = live.playing ? ceremony.items[live.index] ?? null : null;
  const media = item?.mediaId ? mediaMap.get(item.mediaId) : undefined;
  const pos = live.position && item && live.position.itemId === item.id ? live.position : undefined;
  const dur = pos?.dur ?? (item ? itemDuration(item, media) : undefined);
  const t = pos?.t ?? 0;
  const state = live.override ? 'override' : live.warn ? 'warn' : item ? 'playing' : 'idle';
  const label = live.override === 'black' ? 'Siyah ekran' : live.override === 'logo' ? 'Logo gösteriliyor' : item ? (live.finished ? 'Bitti — Sonraki bekleniyor' : 'Yayında') : 'Beklemede';

  return (
    <section aria-label="Şu an projeksiyonda" className="flex flex-col gap-3">
      <div className="tally relative aspect-video w-full overflow-hidden rounded-xl bg-black" data-state={state} style={{ containerType: 'inline-size' }}>
        {live.override === 'black' ? null : (
          <StaticVisual item={live.override === 'logo' ? null : item} media={media} logo={logo} ceremonyName={ceremony.name} elapsed={t} preview />
        )}
        <span className={`absolute left-3 top-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${state === 'playing' ? 'bg-yayin text-gece' : state === 'override' ? 'bg-tehlike text-gece' : state === 'warn' ? 'bg-amber text-gece' : 'bg-perde text-toz'}`}>
          {state === 'playing' && <span className="h-2 w-2 rounded-full bg-gece nabiz" aria-hidden="true" />}
          {label}
        </span>
        {!live.stageOnline && (
          <span className="absolute bottom-3 left-3 rounded-md bg-tehlike/90 px-2 py-1 text-sm font-semibold text-gece">Sahne penceresi açık değil</span>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-semibold">{item?.title ?? (live.index < 0 ? 'Tören başlamadı' : 'Durduruldu')}</h2>
          <p className="truncate text-toz">{item ? (item.subtitle || TYPE_LABEL[item.type]) : 'Başlatmak için Sonraki\'ye basın'}</p>
        </div>
        {item && dur !== undefined && (
          <div className="sayac shrink-0 text-right">
            <div className="baslik text-3xl font-semibold">-{fmt(dur - t)}</div>
            <div className="text-sm text-toz">{fmt(t)} / {fmt(dur)}</div>
          </div>
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-perde" role="progressbar" aria-label="Oynatma ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={dur ? Math.round((t / dur) * 100) : 0}>
        <div className="h-full bg-yayin transition-[width] duration-200" style={{ width: dur ? `${Math.min(100, (t / dur) * 100)}%` : '0%' }} />
      </div>
    </section>
  );
}

export function NextMonitor({ item, ceremony, mediaMap, logo }: Common & { item: Item | null }) {
  const media = item?.mediaId ? mediaMap.get(item.mediaId) : undefined;
  return (
    <section aria-label="Sıradaki öğe" className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-toz">Sıradaki</h2>
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black ring-1 ring-cizgi" style={{ containerType: 'inline-size' }}>
        {item ? <StaticVisual item={item} media={media} logo={logo} ceremonyName={ceremony.name} preview /> : (
          <div className="flex h-full items-center justify-center text-toz">Akışın sonu</div>
        )}
      </div>
      {item && (
        <div className="flex items-center gap-2">
          <ItemIcon type={item.type} className="shrink-0 text-toz" />
          <span className="truncate font-semibold">{item.title}</span>
          <span className="sayac ml-auto text-toz">{fmt(itemDuration(item, media))}</span>
        </div>
      )}
    </section>
  );
}
