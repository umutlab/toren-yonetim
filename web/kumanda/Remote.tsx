import { useMemo, useState } from 'react';
import { SkipForward, SkipBack, Stop, Square, SpeakerSlash, Star, ListBullets, WifiSlash, LockKey, Alarm } from '@phosphor-icons/react';
import { useLink } from '../lib/link';
import { fmt, itemDuration } from '../lib/format';
import { ItemIcon } from '../ui/icons';
import { btn, inputCls, Confirm } from '../ui/kit';
import { TYPE_LABEL } from '../../server/policy';

const PIN_KEY = 'toren-pin';
function initialPin(): string | undefined {
  const fromUrl = new URLSearchParams(location.search).get('pin') ?? undefined;
  if (fromUrl) { try { sessionStorage.setItem(PIN_KEY, fromUrl); } catch { /* gizli sekme */ } history.replaceState(null, '', '/kumanda'); return fromUrl; }
  try { return sessionStorage.getItem(PIN_KEY) ?? undefined; } catch { return undefined; }
}

/** Telefon kumandası: büyük düğmeler, tek elle kullanım. */
export function Remote() {
  const [pin, setPin] = useState(initialPin);
  const { sync, send, status, error } = useLink('kumanda', pin);
  const [list, setList] = useState(false);
  const [goto, setGoto] = useState<number | null>(null);
  const [draft, setDraft] = useState('');

  const live = sync?.live;
  const ceremony = sync?.ceremony;
  const mediaMap = useMemo(() => new Map((sync?.media ?? []).map(m => [m.id, m])), [sync?.media]);

  if (status === 'denied' || !pin) {
    return (
      <main className="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-5 p-4">
        <LockKey size={40} className="text-toz" aria-hidden="true" />
        <h1 className="text-2xl font-semibold">Kumanda PIN'i</h1>
        <p className="text-toz">{pin ? 'PIN yanlış. ' : ''}Laptoptaki panelde <b className="text-isik">Telefon</b> düğmesine basınca görünen 4 haneli PIN'i girin.</p>
        <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); if (/^\d{4}$/.test(draft)) { try { sessionStorage.setItem(PIN_KEY, draft); } catch { /* yok */ } setPin(draft); } }}>
          <label htmlFor="pin" className="text-sm font-semibold text-toz">PIN</label>
          <input id="pin" inputMode="numeric" autoComplete="one-time-code" pattern="\d{4}" maxLength={4} className={`${inputCls} baslik sayac text-center text-3xl tracking-[0.4em]`} value={draft} onChange={e => setDraft(e.target.value.replace(/\D/g, ''))} autoFocus />
          <button className={btn('primary', 'min-h-14 text-lg')} disabled={draft.length !== 4}>Bağlan</button>
        </form>
      </main>
    );
  }

  if (!live || !ceremony) {
    return <main className="flex min-h-full items-center justify-center p-4 text-toz" aria-busy="true">{status === 'closed' ? 'Laptopa bağlanılamıyor. Aynı Wi-Fi ağında mısınız?' : 'Bağlanıyor…'}</main>;
  }

  const cur = live.playing ? ceremony.items[live.index] : undefined;
  const next = ceremony.items[live.index + 1];
  const pos = live.position && cur && live.position.itemId === cur.id ? live.position : undefined;
  const dur = pos?.dur ?? (cur ? itemDuration(cur, cur.mediaId ? mediaMap.get(cur.mediaId) : undefined) : undefined);
  const left = dur !== undefined ? dur - (pos?.t ?? 0) : undefined;

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col gap-4 p-4 pb-8">
      <div className="h-1 rounded-full bg-al" aria-hidden="true" />
      <header className="flex items-center justify-between gap-3">
        <h1 className="truncate text-lg font-semibold">{ceremony.name}</h1>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ${live.mode === 'live' ? 'bg-yayin text-gece' : 'bg-perde text-toz'}`}>
          {live.mode === 'live' ? 'Canlı' : 'Düzenleme'}
        </span>
      </header>

      {status !== 'open' && (
        <div role="alert" className="flex items-center gap-2 rounded-xl bg-tehlike px-3 py-2 font-semibold text-gece"><WifiSlash size={20} aria-hidden="true" /> Bağlantı yok, yeniden bağlanılıyor…</div>
      )}
      {error && Date.now() - error.at < 5000 && <div role="alert" className="rounded-xl bg-tehlike px-3 py-2 font-semibold text-gece">{error.message}</div>}
      {live.warn && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-amber px-3 py-2 font-semibold text-gece">
          <Alarm size={20} aria-hidden="true" /> <span className="sayac">{live.warn.secondsLeft} sn</span> sonra otomatik başlıyor
        </div>
      )}
      {live.override && (
        <div className="rounded-xl bg-tehlike px-3 py-2 font-semibold text-gece">{live.override === 'black' ? 'Projeksiyon siyah' : 'Projeksiyonda logo'}</div>
      )}

      <section aria-label="Şu an" className="rounded-2xl border border-cizgi/60 bg-kursu p-4">
        <p className="text-sm text-toz">Şu an</p>
        <div className="flex items-baseline justify-between gap-3">
          <p className="baslik truncate text-2xl font-semibold">{cur?.title ?? (live.index < 0 ? 'Başlamadı' : 'Durduruldu')}</p>
          {cur && left !== undefined && <p className="baslik sayac shrink-0 text-2xl font-semibold text-yayin">-{fmt(left)}</p>}
        </div>
        <p className="mt-3 text-sm text-toz">Sıradaki</p>
        <p className="truncate font-semibold">{next ? next.title : 'Akışın sonu'}</p>
      </section>

      <button className={btn('primary', 'min-h-24 rounded-2xl text-2xl')} onClick={() => { send({ type: 'next' }); navigator.vibrate?.(30); }} disabled={!ceremony.items.length}>
        <SkipForward size={30} weight="fill" aria-hidden="true" /> {live.index < 0 ? 'Başlat' : 'Sonraki'}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <button className={btn('quiet', 'min-h-14 text-lg')} onClick={() => send({ type: 'prev' })} disabled={live.index <= 0}><SkipBack size={22} aria-hidden="true" /> Önceki</button>
        <button className={btn('quiet', 'min-h-14 text-lg')} onClick={() => send({ type: 'stop' })} disabled={!live.playing}><Stop size={22} aria-hidden="true" /> Durdur</button>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {([
          { cmd: 'black', label: 'Siyah', icon: Square, on: live.override === 'black' },
          { cmd: 'mute', label: 'Sessiz', icon: SpeakerSlash, on: live.muted },
          { cmd: 'logo', label: 'Logo', icon: Star, on: live.override === 'logo' },
        ] as const).map(b => (
          <button key={b.cmd} aria-pressed={b.on} onClick={() => { send({ type: b.cmd }); navigator.vibrate?.(20); }} className={btn(b.on ? 'danger' : 'quiet', 'min-h-16 flex-col gap-1 px-2')}>
            <b.icon size={22} weight={b.on ? 'fill' : 'regular'} aria-hidden="true" /> {b.label}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-3 rounded-2xl border border-cizgi/60 bg-kursu p-4">
        <span className="w-20 shrink-0 font-semibold">Ana ses</span>
        <input type="range" min={0} max={1} step={0.01} value={live.master} onChange={e => send({ type: 'master', value: Number(e.target.value) })} className="h-8 min-w-0 flex-1" />
        <span className="sayac w-12 text-right text-toz">%{Math.round(live.master * 100)}</span>
      </label>

      <button className={btn('ghost', 'min-h-12 justify-start')} onClick={() => setList(l => !l)} aria-expanded={list}>
        <ListBullets size={20} aria-hidden="true" /> {list ? 'Akış listesini gizle' : 'Akış listesini göster'}
      </button>
      {list && (
        <ol className="flex flex-col gap-1">
          {ceremony.items.map((it, i) => (
            <li key={it.id}>
              <button onClick={() => setGoto(i)} className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left ${i === live.index && live.playing ? 'bg-yayin/15 ring-1 ring-yayin/60' : 'hover:bg-perde'}`}>
                <span className="sayac w-6 text-toz">{i + 1}</span>
                <ItemIcon type={it.type} className="text-toz" />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{it.title}</span><span className="block truncate text-[13px] text-toz">{it.subtitle || TYPE_LABEL[it.type]}</span></span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {goto !== null && ceremony.items[goto] && (
        <Confirm title="Bu öğeye geçilsin mi?" confirmLabel="Şimdi başlat" onClose={() => setGoto(null)}
          message={<><b className="text-isik">{ceremony.items[goto].title}</b> hemen projeksiyonda başlayacak.</>}
          onConfirm={() => send({ type: 'goto', index: goto })} />
      )}
    </main>
  );
}
