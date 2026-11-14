import Fastify, { type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import { createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { nanoid } from 'nanoid';
import QRCode from 'qrcode';
import { Hub, type Role } from './hub';
import { isAuthorized, isLoopback, makePin, needsPin, sameOrigin, PinGuard } from './auth';
import { kindFromExt, fileNameFor } from './mediaUtils';
import { TEMPLATES } from './templates';

const ROOT = resolve(process.env.TOREN_ROOT ?? process.cwd());
const DATA = join(ROOT, 'data');
const MEDIA = join(DATA, 'media');
const WEB = join(ROOT, 'dist', 'web');
const PORT = Number(process.env.PORT ?? 5050);
mkdirSync(MEDIA, { recursive: true });

const PIN = process.env.TOREN_PIN ?? makePin();
const hub = new Hub(DATA, MEDIA);
const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024 });

/** Geliştirmede Vite proxy'si üzerinden gelen isteklerin gerçek adresi. */
function clientAddr(req: FastifyRequest): string {
  const peer = req.socket.remoteAddress ?? '';
  const fwd = req.headers['x-forwarded-for'];
  if (isLoopback(peer) && typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return peer;
}
const pinOf = (req: FastifyRequest) => (req.headers['x-pin'] as string | undefined) ?? (req.query as any)?.pin;

function lanUrls(): string[] {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) for (const n of list ?? []) {
    if (n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')) out.push(`http://${n.address}:${PORT}`);
  }
  return out.sort((a, b) => Number(b.includes('192.168.')) - Number(a.includes('192.168.')));
}

await app.register(multipart, { limits: { fileSize: 8 * 1024 ** 3, files: 50 } });
await app.register(websocket);

const guard = new PinGuard();

/** Ağdaki cihaz için PIN + deneme kilidi; laptop serbest. */
function checkPin(addr: string, given: string | undefined): 'ok' | 'locked' | 'bad' {
  if (isLoopback(addr)) return 'ok';
  if (guard.blocked(addr)) return 'locked';
  if (isAuthorized(addr, given, PIN)) { guard.success(addr); return 'ok'; }
  guard.fail(addr);
  return 'bad';
}

app.addHook('onRequest', async (req, reply) => {
  // Başka bir web sitesi laptoptaki tarayıcı üzerinden yazma isteği gönderemez
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req.headers.origin, req.headers.host)) {
    return reply.code(403).send({ error: 'İzin verilmeyen kaynak.' });
  }
  // /api ve /media (kodlanmış yollar dahil): ağdaki cihaz PIN ister
  if (!needsPin(req.url)) return;
  const r = checkPin(clientAddr(req), pinOf(req));
  if (r === 'locked') return reply.code(429).send({ error: 'Çok fazla yanlış PIN. 1 dakika sonra deneyin.' });
  if (r === 'bad') return reply.code(401).send({ error: 'PIN gerekli.' });
});
const loopbackOnly = async (req: FastifyRequest, reply: any) => {
  if (!isLoopback(clientAddr(req))) return reply.code(403).send({ error: 'Yalnızca laptoptan.' });
};

await app.register(fastifyStatic, { root: MEDIA, prefix: '/media/', decorateReply: false, maxAge: 0 });
if (existsSync(WEB)) await app.register(fastifyStatic, { root: WEB, prefix: '/', wildcard: false, index: false });

app.get('/ws', { websocket: true }, (socket, req) => {
  const q = req.query as { role?: string; pin?: string };
  const role: Role = q.role === 'sahne' || q.role === 'kumanda' ? q.role : 'panel';
  const addr = clientAddr(req);
  if (!sameOrigin(req.headers.origin, req.headers.host)) { socket.close(4003, 'Origin'); return; }
  if (checkPin(addr, q.pin) !== 'ok') { socket.close(4001, 'PIN'); return; }
  // Panel ve sahne sadece laptoptan; ağdaki her cihaz kumanda rolündedir
  hub.add(socket as any, isLoopback(addr) ? role : 'kumanda');
});

app.get('/api/bootstrap', async () => ({
  ...hub.sync(),
  templates: TEMPLATES.map(t => ({ id: t.id, name: t.name, description: t.description, count: t.items.length })),
}));

app.post('/api/ceremonies', { preHandler: loopbackOnly }, async (req, reply) => {
  const b = (req.body ?? {}) as { templateId?: string; name?: string };
  const c = hub.createCeremony(b.templateId, b.name);
  const err = hub.activate(c.id);
  if (err) { hub.broadcast(); return reply.code(201).send({ id: c.id, warning: err }); }
  return reply.code(201).send({ id: c.id });
});
app.post('/api/ceremonies/:id/duplicate', { preHandler: loopbackOnly }, async (req, reply) => {
  const c = hub.duplicateCeremony((req.params as any).id);
  if (!c) return reply.code(404).send({ error: 'Tören bulunamadı.' });
  hub.broadcast();
  return { id: c.id };
});
app.post('/api/ceremonies/:id/activate', { preHandler: loopbackOnly }, async (req, reply) => {
  const err = hub.activate((req.params as any).id);
  return err ? reply.code(409).send({ error: err }) : { ok: true };
});
app.patch('/api/ceremonies/:id', { preHandler: loopbackOnly }, async (req, reply) => {
  const err = hub.patchCeremony((req.params as any).id, (req.body ?? {}) as any);
  return err ? reply.code(404).send({ error: err }) : { ok: true };
});
app.delete('/api/ceremonies/:id', { preHandler: loopbackOnly }, async (req, reply) => {
  const err = hub.deleteCeremony((req.params as any).id);
  return err ? reply.code(409).send({ error: err }) : { ok: true };
});

app.post('/api/media', { preHandler: loopbackOnly }, async (req, reply) => {
  const created: { id: string; kind: string; name: string }[] = [];
  const rejected: string[] = [];
  for await (const part of req.files()) {
    const kind = kindFromExt(part.filename);
    if (!kind) { rejected.push(part.filename); part.file.resume(); continue; }
    const id = nanoid(10);
    const file = fileNameFor(id, part.filename);
    const dest = join(MEDIA, file);
    try {
      await pipeline(part.file, createWriteStream(dest));
    } catch {
      rmSync(dest, { force: true }); // yarım kalan yüklemeyi bırakma
      rejected.push(part.filename);
      continue;
    }
    if (part.file.truncated) { rmSync(dest, { force: true }); rejected.push(part.filename); continue; }
    hub.addMedia({ id, originalName: part.filename, file, kind, status: 'analyzing', gainDb: 0, addedAt: Date.now() });
    created.push({ id, kind, name: part.filename });
  }
  return reply.code(created.length ? 201 : 400).send({ created, rejected });
});
app.delete('/api/media/:id', { preHandler: loopbackOnly }, async (req, reply) => {
  const err = hub.deleteMedia((req.params as any).id);
  return err ? reply.code(409).send({ error: err }) : { ok: true };
});

app.get('/api/info', { preHandler: loopbackOnly }, async () => {
  const urls = lanUrls();
  const remoteUrl = urls[0] ? `${urls[0]}/kumanda?pin=${PIN}` : null;
  return { pin: PIN, urls, remoteUrl, qr: remoteUrl ? await QRCode.toDataURL(remoteUrl, { margin: 1, width: 280 }) : null };
});

app.post('/api/sahne/ac', { preHandler: loopbackOnly }, async (_req, reply) => {
  const script = join(ROOT, 'scripts', 'baslat.ps1');
  if (process.platform !== 'win32' || !existsSync(script)) return reply.code(501).send({ error: 'Otomatik açma bu sistemde yok. Sahne penceresini elle açın.' });
  spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-SadeceSahne', '-Port', String(PORT)], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  return { ok: true };
});

// Tek sayfa uygulama: /panel, /sahne, /kumanda
for (const p of ['/panel', '/sahne', '/kumanda']) {
  app.get(p, async (_req, reply) => (existsSync(WEB) ? reply.sendFile('index.html', WEB) : reply.redirect(`http://localhost:5173${p}`)));
}
app.get('/', async (_req, reply) => reply.redirect('/panel'));

const shutdown = () => { try { hub.flush(); } finally { process.exit(0); } };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown); // Windows'ta konsol penceresi kapatılınca

try {
  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`\n  Tören Yönetim çalışıyor`);
  console.log(`  Panel:    http://localhost:${PORT}/panel`);
  console.log(`  Telefon:  ${lanUrls()[0] ?? '(ağ bulunamadı)'}/kumanda   PIN: ${PIN}\n`);
} catch (e: any) {
  if (e?.code === 'EADDRINUSE') console.error(`Port ${PORT} kullanımda. Program zaten açık olabilir.`);
  else console.error(e);
  process.exit(1);
}
