// Okul laptopu için taşınabilir ZIP üretir (internetli bir makinede çalıştırın):
//   npm run paket  →  paket/TorenYonetim.zip
// İçinde node.exe, derlenmiş arayüz/sunucu, üretim bağımlılıkları ve ffmpeg bulunur.
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const out = join(root, 'paket');
const app = join(out, 'TorenYonetim');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
mkdirSync(app, { recursive: true });

run('npm run build');

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: pkg.name, version: pkg.version, private: true, type: 'module', dependencies: pkg.dependencies }, null, 2));
run('npm install --omit=dev --no-audit --no-fund', app);

// ffmpeg ikili dosyası kurulum betiğiyle iner; inmediyse geliştirme kopyasını al
const ff = 'node_modules/ffmpeg-static/ffmpeg.exe';
if (!existsSync(join(app, ff)) && existsSync(join(root, ff))) cpSync(join(root, ff), join(app, ff));

cpSync(join(root, 'dist'), join(app, 'dist'), { recursive: true });
mkdirSync(join(app, 'node'));
cpSync(process.execPath, join(app, 'node', 'node.exe'));
mkdirSync(join(app, 'scripts'));
cpSync(join(root, 'scripts', 'baslat.ps1'), join(app, 'scripts', 'baslat.ps1'));
cpSync(join(root, 'Baslat.bat'), join(app, 'Baslat.bat'));
cpSync(join(root, 'scripts', 'Telefon-Izni-Ac.bat'), join(app, 'Telefon-Izni-Ac.bat'));
cpSync(join(root, 'README.md'), join(app, 'BENIOKU.md'));

run(`powershell -NoProfile -Command "Compress-Archive -Path '${app}' -DestinationPath '${join(out, 'TorenYonetim.zip')}' -Force"`);
console.log(`\nHazır: ${join(out, 'TorenYonetim.zip')}`);
