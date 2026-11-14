import { useEffect, useState } from 'react';
import { DeviceMobile } from '@phosphor-icons/react';
import { Modal, btn, inputCls, Field } from '../ui/kit';
import { api } from '../lib/api';

export interface TemplateInfo { id: string; name: string; description: string; count: number }

export function NewCeremonyDialog({ onClose, onCreated, onError }: { onClose: () => void; onCreated: () => void; onError: (m: string) => void }) {
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [pick, setPick] = useState('10-kasim');
  const [name, setName] = useState('');
  useEffect(() => { api<{ templates: TemplateInfo[] }>('/api/bootstrap').then(r => setTemplates(r.templates)).catch(e => onError(e.message)); }, [onError]);
  const create = async () => {
    try { await api('/api/ceremonies', 'POST', { templateId: pick, name: name.trim() || undefined }); onCreated(); onClose(); }
    catch (e: any) { onError(e.message); }
  };
  return (
    <Modal title="Yeni tören" onClose={onClose} wide>
      <fieldset>
        <legend className="mb-3 text-toz">Bir şablon seçin. Akış hazır gelir, dosyaları sonra bırakırsınız.</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map(t => (
            <label key={t.id} className={`flex min-h-20 cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors ${pick === t.id ? 'border-secili bg-secili/10' : 'border-cizgi/60 hover:bg-perde'}`}>
              <input type="radio" name="sablon" value={t.id} checked={pick === t.id} onChange={() => setPick(t.id)} className="sr-only" />
              <span className="baslik font-semibold leading-tight">{t.name}</span>
              <span className="text-sm text-toz">{t.description} · {t.count} öğe</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Tören adı" htmlFor="yeni-ad" hint="Boş bırakırsanız şablon adı kullanılır.">
            <input id="yeni-ad" className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="ör. 10 Kasım 2026 — Atatürk İlkokulu" onKeyDown={e => e.key === 'Enter' && create()} />
          </Field>
        </div>
        <button className={btn('primary', 'sm:mb-[26px]')} onClick={create}>Töreni oluştur</button>
      </div>
    </Modal>
  );
}

export function RenameDialog({ current, onClose, onSave }: { current: string; onClose: () => void; onSave: (n: string) => void }) {
  const [v, setV] = useState(current);
  return (
    <Modal title="Töreni yeniden adlandır" onClose={onClose}>
      <Field label="Tören adı" htmlFor="ad-degis">
        <input id="ad-degis" className={inputCls} value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && v.trim()) { onSave(v.trim()); onClose(); } }} />
      </Field>
      <div className="mt-6 flex justify-end gap-3">
        <button className={btn('quiet')} onClick={onClose}>Vazgeç</button>
        <button className={btn('primary')} disabled={!v.trim()} onClick={() => { onSave(v.trim()); onClose(); }}>Kaydet</button>
      </div>
    </Modal>
  );
}

interface Info { pin: string; urls: string[]; remoteUrl: string | null; qr: string | null }

export function PhoneDialog({ onClose, remotes }: { onClose: () => void; remotes: number }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Info>('/api/info').then(setInfo).catch(e => setErr(e.message)); }, []);
  return (
    <Modal title="Telefondan kumanda" onClose={onClose}>
      {err && <p role="alert" className="text-tehlike">{err}</p>}
      {info && !info.remoteUrl && (
        <p className="text-toz">Laptop bir ağa bağlı görünmüyor. Telefon ile laptop aynı Wi-Fi ağında olmalı.</p>
      )}
      {info?.qr && (
        <div className="flex flex-col items-center gap-4">
          <img src={info.qr} alt="Kumanda adresinin QR kodu" className="h-64 w-64 rounded-xl bg-white p-2" />
          <div className="text-center">
            <p className="text-toz">Telefonun kamerasıyla okutun ya da adresi yazın:</p>
            <p className="sayac mt-1 break-all font-semibold">{info.urls[0]}/kumanda</p>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-gece px-4 py-2">
            <span className="text-toz">PIN</span>
            <span className="baslik sayac text-3xl font-semibold tracking-[0.2em]">{info.pin}</span>
          </div>
          <p className="flex items-center gap-2 text-sm text-toz"><DeviceMobile size={18} aria-hidden="true" /> Bağlı telefon: {remotes}</p>
          <p className="text-[13px] text-toz">Telefon bağlanamıyorsa Windows Güvenlik Duvarı izin vermemiş olabilir. Klasördeki <b>Telefon-Izni-Ac.bat</b> dosyasını bir kez yönetici olarak çalıştırın.</p>
        </div>
      )}
    </Modal>
  );
}
