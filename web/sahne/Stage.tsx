import { useEffect, useMemo, useRef, useState } from 'react';
import type { Ceremony, Command, Item, LiveState, Media } from '../../shared/types';
import { useLink } from '../lib/link';
import { AudioEngine } from './audio';
import { StaticVisual, LogoVisual } from '../ui/Visual';
import { bgPolicy } from '../../server/policy';
import { dbToGain, mediaUrl } from '../lib/format';

const TIMED = new Set(['countdown', 'wait', 'silence', 'image']);
const AV = new Set(['video', 'audio', 'anthem', 'silence']);
const FILE_ONLY = new Set(['video', 'audio', 'image']);

interface LayerSpec { key: string; item: Item | null; leaving: boolean }

/** Projeksiyon çıkışı: yalnızca içerik, imleç yok, tüm oynatma burada. */
export function Stage() {
  const { sync, send, status } = useLink('sahne');
  const engine = useMemo(() => new AudioEngine(), []);
  const [armed, setArmed] = useState(() => !engine.suspended);
  const [layers, setLayers] = useState<LayerSpec[]>([]);

  const live = sync?.live;
  const ceremony = sync?.ceremony;
  const mediaMap = useMemo(() => new Map((sync?.media ?? []).map(m => [m.id, m])), [sync?.media]);
  const logo = ceremony?.logoMediaId ? mediaMap.get(ceremony.logoMediaId) : undefined;

  // Otomatik oynatma izni (Edge kiosk bayrağı ile gerek kalmaz)
  useEffect(() => {
    // Ses aygıtı değişirse önce kendiliğinden sürdürmeyi dene; ancak başaramazsa uyarı göster
    let timer: number | undefined;
    const check = () => {
      if (!engine.suspended) { window.clearTimeout(timer); setArmed(true); return; }
      engine.ctx.resume().catch(() => undefined);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setArmed(!engine.suspended), 1500);
    };
    engine.ctx.addEventListener('statechange', check);
    check();
    return () => { window.clearTimeout(timer); engine.ctx.removeEventListener('statechange', check); };
  }, [engine]);

  useEffect(() => { if (live) engine.setMaster(live.master, live.muted); }, [engine, live?.master, live?.muted]);

  // Oynayan öğe → katman. Durdurulunca ya da başlamadan önce logo gösterilir.
  const current: Item | null = live && ceremony && live.playing ? ceremony.items[live.index] ?? null : null;
  const key = live ? (current ? `${live.cue}:${current.id}` : `idle:${live.cue}`) : 'boot';
  useEffect(() => {
    setLayers(prev => {
      if (prev.length && prev[prev.length - 1].key === key && !prev[prev.length - 1].leaving) return prev;
      return [...prev.filter(l => !l.leaving).map(l => ({ ...l, leaving: true })), { key, item: current, leaving: false }];
    });
    const t = setTimeout(() => setLayers(prev => prev.filter(l => !l.leaving)), 2200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Öğe metni düzenlenirse aktif katmanı güncelle
  useEffect(() => {
    if (!current) return;
    setLayers(prev => prev.map(l => (l.key === key ? { ...l, item: current } : l)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.title, current?.subtitle, current?.mediaId]);

  const arm = async () => {
    await engine.ctx.resume();
    setArmed(!engine.suspended);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  if (!sync || !live || !ceremony) {
    return <div className="sahne h-full w-full" aria-busy="true" />;
  }

  return (
    <div className="sahne relative h-full w-full overflow-hidden" style={{ containerType: 'inline-size' }}>
      {layers.map(l => (
        <Layer
          key={l.key}
          item={l.item}
          leaving={l.leaving}
          live={live}
          ceremony={ceremony}
          media={l.item?.mediaId ? mediaMap.get(l.item.mediaId) : undefined}
          logo={logo}
          engine={engine}
          send={send}
        />
      ))}

      {/* Acil durum katmanları */}
      <div className="katman absolute inset-0 bg-black" style={{ opacity: live.override === 'black' ? 1 : 0, pointerEvents: 'none' }} />
      <div className="katman absolute inset-0 bg-black" style={{ opacity: live.override === 'logo' ? 1 : 0, pointerEvents: 'none' }} aria-hidden={live.override !== 'logo'}>
        <LogoVisual logo={logo} name={ceremony.name} />
      </div>

      <BgMusic engine={engine} ceremony={ceremony} live={live} current={current} mediaMap={mediaMap} />

      {!armed && (
        <button
          onClick={arm}
          className="absolute inset-0 z-10 flex cursor-pointer flex-col items-center justify-center gap-3 bg-gece/95 text-isik"
          style={{ cursor: 'pointer' }}
        >
          <span className="baslik text-3xl font-semibold">Sahneyi hazırlamak için tıklayın</span>
          <span className="text-toz">Tarayıcı ses çalmadan önce bir kez izin istiyor. Tıkladıktan sonra bu ekran kaybolur.</span>
        </button>
      )}
      {/* Bağlantı koparsa projeksiyonda hiçbir uyarı gösterilmez; panel bunu "Sahne penceresi açık değil" olarak bildirir */}
      <span hidden data-baglanti={status} />
    </div>
  );
}

interface LayerProps {
  item: Item | null;
  leaving: boolean;
  live: LiveState;
  ceremony: Ceremony;
  media?: Media;
  logo?: Media;
  engine: AudioEngine;
  send: (c: Command) => void;
}

function Layer({ item, leaving, live, ceremony, media, logo, engine, send }: LayerProps) {
  const [shown, setShown] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const elRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const camRef = useRef<HTMLVideoElement>(null);
  const gainRef = useRef<GainNode | null>(null);
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;
  const [camFailed, setCamFailed] = useState(false);
  // Hazırlık durumu öğe başladığı anda sabitlenir: dönüştürme sonradan bitse bile kendiliğinden çalmaz
  const [startReady] = useState(() => media?.status === 'ready');
  const usable = startReady ? media : undefined;
  const avSrc = item && AV.has(item.type) && usable && usable.kind !== 'image' ? mediaUrl(usable.file) : undefined;
  const isVideo = usable?.kind === 'video';
  // Dosyası olmayan/hazır olmayan video, ses, görsel: siyah değil logo gösterilir ve öğe atlanır
  const unready = !!item && FILE_ONLY.has(item.type) && !usable;

  useEffect(() => { const r = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(r); }, []);

  useEffect(() => {
    if (!unready || !item) return;
    const t = setTimeout(() => { if (!leavingRef.current) send({ type: 'ended', itemId: item.id }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unready]);

  // Medya başlat + giriş fade
  useEffect(() => {
    const el = elRef.current;
    if (!el || !avSrc || !item) return;
    const g = engine.connect(el);
    gainRef.current = g;
    const target = dbToGain((media?.gainDb ?? 0) + item.gainOffsetDb);
    g.gain.value = item.fadeInMs > 0 ? 0 : target;
    el.currentTime = 0;
    el.play().catch(() => undefined);
    if (item.fadeInMs > 0) engine.ramp(g, target, item.fadeInMs);
    const pos = setInterval(() => {
      // Saygı duruşunun konumu süre sayacından gelir (sirenden değil)
      if (item.type !== 'silence' && !leavingRef.current && el.duration) send({ type: 'position', itemId: item.id, t: el.currentTime, dur: el.duration });
    }, 250);
    return () => clearInterval(pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avSrc]);

  // Elle kazanç değişikliği canlı uygulanır
  useEffect(() => {
    if (gainRef.current && item && !leaving) engine.ramp(gainRef.current, dbToGain((media?.gainDb ?? 0) + item.gainOffsetDb), 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.gainOffsetDb, media?.gainDb]);

  // Çıkış fade
  useEffect(() => {
    if (!leaving) return;
    const el = elRef.current, g = gainRef.current;
    if (el && g) {
      const ms = Math.min(2000, Math.max(150, item?.fadeOutMs ?? 300));
      engine.ramp(g, 0, ms);
      const t = setTimeout(() => el.pause(), ms + 50);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  // Süreli öğeler (geri sayım, bekleme, saygı duruşu, görsel)
  useEffect(() => {
    if (!item || !TIMED.has(item.type) || !item.durationSec) return;
    const start = performance.now();
    const dur = item.durationSec;
    const tick = setInterval(() => {
      const t = (performance.now() - start) / 1000;
      setElapsed(t);
      if (leavingRef.current) return;
      if (!avSrc || item.type === 'silence') send({ type: 'position', itemId: item.id, t: Math.min(t, dur), dur });
      if (t >= dur) { clearInterval(tick); send({ type: 'ended', itemId: item.id }); }
    }, 250);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  // Kamera
  useEffect(() => {
    if (item?.type !== 'camera') return;
    let stream: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { width: 1920, height: 1080 }, audio: false })
      .then(s => { stream = s; if (camRef.current) { camRef.current.srcObject = s; camRef.current.play().catch(() => undefined); } })
      .catch(() => setCamFailed(true));
    if (!navigator.mediaDevices) setCamFailed(true);
    return () => stream?.getTracks().forEach(t => t.stop());
  }, [item?.type]);

  const onEnded = () => {
    if (!item || leavingRef.current || item.loop) return;
    if (item.type === 'silence') return; // saygı duruşu süreyle biter
    send({ type: 'ended', itemId: item.id });
  };

  return (
    <div className="katman absolute inset-0" style={{ opacity: shown && !leaving ? 1 : 0 }} aria-hidden={leaving}>
      {unready || camFailed
        ? <LogoVisual logo={logo} name={ceremony.name} />
        : <StaticVisual item={item} media={usable} logo={logo} ceremonyName={ceremony.name} elapsed={elapsed} />}
      {avSrc && (isVideo
        ? <video ref={elRef} src={avSrc} className="absolute inset-0 h-full w-full bg-black object-contain" loop={item?.loop} playsInline onEnded={onEnded} />
        : <audio ref={elRef} src={avSrc} loop={item?.loop} onEnded={onEnded} />)}
      {item?.type === 'camera' && !camFailed && <video ref={camRef} className="absolute inset-0 h-full w-full bg-black object-contain" muted playsInline />}
      {/* live parametresi yeniden çizimi tetikler (override vb.) */}
      <span hidden>{live.cue}</span>
    </div>
  );
}

/** Fon müziği: öğe türüne göre durur / kısılır / çalar. */
function BgMusic({ engine, ceremony, live, current, mediaMap }: {
  engine: AudioEngine; ceremony: Ceremony; live: LiveState; current: Item | null; mediaMap: Map<string, Media>;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const gainRef = useRef<GainNode | null>(null);
  const tracks = useMemo(() => ceremony.bgPlaylist.map(id => mediaMap.get(id)).filter((m): m is Media => !!m && m.status === 'ready' && m.kind !== 'image'), [ceremony.bgPlaylist, mediaMap]);
  const [idx, setIdx] = useState(0);
  const track = tracks.length ? tracks[idx % tracks.length] : undefined;

  const policy = current ? bgPolicy(current) : 'play';
  const factor = policy === 'stop' ? 0 : policy === 'duck' ? 0.2 : 1;
  const target = track ? live.bg * factor * dbToGain(track.gainDb) : 0;
  // Marş ve saygı duruşunda müzik hızlı susar, diğer geçişler yumuşak
  const forced = current?.type === 'anthem' || current?.type === 'silence';
  const fadeMs = forced ? 250 : 800;

  // <audio> hep DOM'da kalır: motor bağlantısı (ses seviyesi, sessiz, kısma) hiç kopmaz
  useEffect(() => {
    if (ref.current && !gainRef.current) gainRef.current = engine.connect(ref.current);
  }, [engine]);

  useEffect(() => {
    const el = ref.current, g = gainRef.current;
    if (!el || !g) return;
    engine.ramp(g, target, fadeMs);
    if (track && target > 0.001) { el.play().catch(() => undefined); return; }
    const t = setTimeout(() => el.pause(), fadeMs + 50);
    return () => clearTimeout(t);
  }, [engine, target, track?.id, fadeMs]);

  const next = () => {
    if (!tracks.length) return;
    setIdx(i => (ceremony.bgShuffle && tracks.length > 1 ? (i + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length : (i + 1) % tracks.length));
  };

  return <audio ref={ref} src={track ? mediaUrl(track.file) : undefined} onEnded={next} onError={() => { if (tracks.length > 1) next(); }} />;
}
