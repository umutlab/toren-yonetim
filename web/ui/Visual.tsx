import { useEffect, useState } from 'react';
import type { Item, Media } from '../../shared/types';
import { fmt, mediaUrl } from '../lib/format';
import { ItemIcon } from './icons';
import { TYPE_LABEL } from '../../server/policy';

/**
 * Sahnede görünen durağan görseller. Boyutlar kapsayıcı genişliğine (cqw) göre
 * ölçeklenir; aynı bileşen hem projeksiyonda hem paneldeki önizlemede kullanılır.
 */

/** Türk bayrağı — 2994 sayılı Kanun oranlarına göre (G = yükseklik). */
export function TurkishFlag({ className }: { className?: string }) {
  const G = 800;
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 100 : 100 * 0.382;
    const a = Math.PI + (i * Math.PI) / 5;
    return `${(450 + G / 3 + r * Math.cos(a)).toFixed(2)},${(400 + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 1200 800" className={className} role="img" aria-label="Türk bayrağı">
      <rect width="1200" height="800" fill="#E30A17" />
      <circle cx="400" cy="400" r="200" fill="#fff" />
      <circle cx="450" cy="400" r="160" fill="#E30A17" />
      <polygon points={pts} fill="#fff" />
    </svg>
  );
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(new Date()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function Card({ title, subtitle, solemn }: { title: string; subtitle?: string; solemn?: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-[8cqw] text-center">
      <div className={`mb-[2.4cqw] h-[0.5cqw] w-[7cqw] rounded-full ${solemn ? 'bg-white/40' : 'bg-al'}`} />
      <h2 className={`baslik font-semibold leading-[1.08] text-balance ${solemn ? 'text-[5.4cqw] text-white/90' : 'text-[6.4cqw] text-white'}`}>{title}</h2>
      {subtitle && <p className="mt-[1.8cqw] max-w-[70cqw] text-[2.6cqw] leading-snug text-white/70 text-balance">{subtitle}</p>}
    </div>
  );
}

export function LogoVisual({ logo, name }: { logo?: Media; name: string }) {
  if (logo && logo.kind === 'image') return <img src={mediaUrl(logo.file)} alt="" className="h-full w-full object-contain p-[6cqw]" />;
  return <Card title={name} />;
}

interface Props {
  item: Item | null;
  media?: Media;
  logo?: Media;
  ceremonyName: string;
  /** Saniye cinsinden başlangıçtan beri geçen süre (geri sayım için) */
  elapsed?: number;
  /** Panel önizlemesi: video yerine küçük resim gösterir */
  preview?: boolean;
}

export function StaticVisual({ item, media, logo, ceremonyName, elapsed = 0, preview }: Props) {
  const now = useNow(item?.type === 'clock');
  if (!item) return <LogoVisual logo={logo} name={ceremonyName} />;
  switch (item.type) {
    case 'text':
      return <Card title={item.title} subtitle={item.subtitle} />;
    case 'silence':
      return <Card title={item.title} subtitle={item.subtitle} solemn />;
    case 'anthem':
      if (media?.kind === 'video') return preview && media.thumb ? <img src={mediaUrl(media.thumb)} alt="" className="h-full w-full object-contain" /> : null;
      return <div className="flex h-full w-full items-center justify-center p-[7cqw]"><TurkishFlag className="max-h-full max-w-full shadow-2xl" /></div>;
    case 'clock':
      return (
        <div className="flex h-full w-full items-center justify-center">
          <span className="baslik sayac text-[14cqw] font-semibold text-white">
            {now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
        </div>
      );
    case 'countdown': {
      const left = Math.max(0, (item.durationSec ?? 0) - elapsed);
      return (
        <div className="flex h-full w-full flex-col items-center justify-center text-center">
          <p className="text-[2.8cqw] text-white/70">{item.title}</p>
          <span className="baslik sayac text-[17cqw] font-semibold leading-none text-white">{fmt(left)}</span>
        </div>
      );
    }
    case 'image':
      return media ? <img src={mediaUrl(media.file)} alt="" className="h-full w-full object-contain" /> : null;
    case 'video':
      return preview && media?.thumb ? <img src={mediaUrl(media.thumb)} alt="" className="h-full w-full object-contain" /> : null;
    case 'camera':
      return preview ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-[1cqw] text-white/70">
          <ItemIcon type="camera" size={40} /><span className="text-[3cqw]">Canlı kamera</span>
        </div>
      ) : null;
    case 'black':
      return null;
    case 'audio':
    case 'logo':
    case 'wait':
      return <LogoVisual logo={logo} name={ceremonyName} />;
    default:
      return <Card title={TYPE_LABEL[item.type]} />;
  }
}
