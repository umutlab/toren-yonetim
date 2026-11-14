import { nanoid } from 'nanoid';
import type { Ceremony, Item, ItemType, Template } from '../shared/types';
import { defaultItem } from './policy';

type Spec = [ItemType, string, Partial<Omit<Item, 'id' | 'type' | 'title'>>?];

function build(specs: Spec[]): Omit<Item, 'id'>[] {
  return specs.map(([type, title, extra]) => {
    const { id: _id, ...base } = defaultItem(type, title);
    return { ...base, ...(extra ?? {}) };
  });
}

// Ortak açılış: logo, saygı duruşu, İstiklal Marşı
const ACILIS: Spec[] = [
  ['logo', 'Açılış logosu'],
  ['silence', 'Saygı duruşu', { subtitle: 'Aziz Atatürk ve silah arkadaşları anısına', durationSec: 60 }],
  ['anthem', 'İstiklal Marşı', { autoNext: false }],
];
const KAPANIS: Spec[] = [
  ['text', 'Kapanış', { subtitle: 'Katılımınız için teşekkür ederiz' }],
  ['logo', 'Kapanış logosu'],
];

export const TEMPLATES: Template[] = [
  {
    id: '10-kasim', name: '10 Kasım Atatürk\'ü Anma', description: 'Saat 09:05\'te otomatik saygı duruşu',
    items: build([
      ['logo', 'Açılış logosu'],
      ['silence', 'Saygı duruşu ve siren', { subtitle: '10 Kasım 1938 — 09:05', durationSec: 60, trigger: { time: '09:05' } }],
      ['anthem', 'İstiklal Marşı'],
      ['text', 'Açılış konuşması', { subtitle: 'Okul Müdürü' }],
      ['video', 'Atatürk belgeseli'],
      ['text', 'Şiir', { subtitle: 'Öğrenci adı' }],
      ['image', 'Atatürk fotoğrafları', { durationSec: 10 }],
      ...KAPANIS,
    ]),
  },
  {
    id: '29-ekim', name: '29 Ekim Cumhuriyet Bayramı', description: 'Cumhuriyetin ilanı kutlaması',
    items: build([
      ...ACILIS,
      ['text', 'Günün anlam ve önemi', { subtitle: 'Konuşmacı adı' }],
      ['text', 'Şiir', { subtitle: 'Öğrenci adı' }],
      ['audio', 'Gösteri müziği'],
      ['video', 'Cumhuriyet videosu'],
      ['audio', 'Onuncu Yıl Marşı'],
      ...KAPANIS,
    ]),
  },
  {
    id: '24-kasim', name: '24 Kasım Öğretmenler Günü', description: 'Öğretmenlerimize teşekkür',
    items: build([
      ...ACILIS,
      ['text', 'Günün anlam ve önemi', { subtitle: 'Konuşmacı adı' }],
      ['video', 'Öğretmenlerimize video'],
      ['image', 'Fotoğraf slaytı', { durationSec: 8 }],
      ['text', 'Şiir', { subtitle: 'Öğrenci adı' }],
      ['audio', 'Müzik dinletisi'],
      ...KAPANIS,
    ]),
  },
  {
    id: '23-nisan', name: '23 Nisan Ulusal Egemenlik ve Çocuk Bayramı', description: 'TBMM\'nin açılışı ve çocuk bayramı',
    items: build([...ACILIS, ['text', 'Günün anlam ve önemi'], ['text', 'Şiir'], ['audio', 'Gösteri müziği'], ['video', 'Bayram videosu'], ...KAPANIS]),
  },
  {
    id: '19-mayis', name: '19 Mayıs Atatürk\'ü Anma, Gençlik ve Spor Bayramı', description: 'Kurtuluş Savaşı\'nın başlangıcı',
    items: build([...ACILIS, ['text', 'Günün anlam ve önemi'], ['text', 'Şiir'], ['audio', 'Gösteri müziği'], ['audio', 'Gençlik Marşı'], ...KAPANIS]),
  },
  {
    id: '30-agustos', name: '30 Ağustos Zafer Bayramı', description: 'Büyük Taarruz ve Başkomutanlık Meydan Muharebesi',
    items: build([...ACILIS, ['text', 'Günün anlam ve önemi'], ['video', 'Zafer videosu'], ['text', 'Şiir'], ...KAPANIS]),
  },
  {
    id: '18-mart', name: '18 Mart Çanakkale Zaferi ve Şehitleri Anma', description: 'Şehitlerimizi rahmetle anıyoruz',
    items: build([...ACILIS, ['text', 'Günün anlam ve önemi'], ['video', 'Çanakkale belgeseli'], ['text', 'Şiir'], ['audio', 'Çanakkale türküsü'], ...KAPANIS]),
  },
  {
    id: '15-temmuz', name: '15 Temmuz Demokrasi ve Millî Birlik Günü', description: 'Şehitlerimizi anma',
    items: build([...ACILIS, ['text', 'Günün anlam ve önemi'], ['video', 'Anma videosu'], ['text', 'Şiir'], ...KAPANIS]),
  },
  {
    id: 'mezuniyet', name: 'Mezuniyet Töreni', description: 'Diploma ve belge töreni',
    items: build([
      ...ACILIS,
      ['audio', 'Giriş müziği', { loop: true }],
      ['text', 'Açılış konuşması', { subtitle: 'Okul Müdürü' }],
      ['video', 'Okul anıları videosu'],
      ['text', 'Diploma takdimi', { subtitle: 'Sınıf adı' }],
      ['text', 'Veda konuşması', { subtitle: 'Öğrenci temsilcisi' }],
      ['audio', 'Kep atma müziği'],
      ...KAPANIS,
    ]),
  },
  {
    id: 'genel', name: 'Genel Etkinlik', description: 'Kurum, düğün, konferans vb.',
    items: build([
      ['countdown', 'Başlamaya kalan süre', { durationSec: 300, autoNext: true }],
      ['logo', 'Karşılama'],
      ['text', 'Hoş geldiniz', { subtitle: 'Etkinlik adı' }],
      ['text', 'Konuşmacı', { subtitle: 'Ad Soyad — Unvan' }],
      ['video', 'Tanıtım videosu'],
      ...KAPANIS,
    ]),
  },
  { id: 'bos', name: 'Boş tören', description: 'Sıfırdan kendin oluştur', items: build([['logo', 'Logo']]) },
];

export function ceremonyFromTemplate(t: Template, name?: string): Ceremony {
  return {
    id: nanoid(10),
    name: name ?? t.name,
    items: t.items.map(i => ({ ...structuredClone(i), id: nanoid(10) })),
    bgPlaylist: [],
    bgShuffle: false,
    updatedAt: Date.now(),
  };
}
