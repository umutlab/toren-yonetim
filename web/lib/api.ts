export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error ?? `İstek başarısız (${res.status}).`);
  return data as T;
}

export interface Uploaded { id: string; kind: 'video' | 'audio' | 'image'; name: string }

/** Dosyaları sunucuya yükler; ilerleme 0..1 bildirilir. */
export function uploadFiles(files: File[], onProgress: (p: number) => void): Promise<{ created: Uploaded[]; rejected: string[] }> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    for (const f of files) fd.append('file', f, f.name);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      try { resolve(JSON.parse(xhr.responseText)); } catch { reject(new Error('Yükleme yanıtı okunamadı.')); }
    };
    xhr.onerror = () => reject(new Error('Yükleme başarısız. Sunucu açık mı?'));
    xhr.send(fd);
  });
}
