// Builds release/DataCorp.exe with the C# compiler that is part of Windows. Run it with: npm run windows
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const csc = path.join(process.env.WINDIR ?? 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), root = path.resolve(import.meta.dirname, '..'), dist = path.join(root, 'dist'), out = path.join(root, 'release');
if (!fs.existsSync(csc)) throw new Error('The Windows app can only be built on Windows.'); fs.mkdirSync(out, { recursive: true });
// An icon file is a short header in front of a PNG
const png = fs.readFileSync(path.join(import.meta.dirname, 'icon-256.png')), head = Buffer.alloc(22); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18); const ico = path.join(out, 'DataCorp.ico'); fs.writeFileSync(ico, Buffer.concat([head, png]));
const files = fs.readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !f.name.startsWith('trailer.')).map(f => path.join(f.parentPath, f.name));
execFileSync(csc, ['/nologo', '/target:winexe', '/optimize', `/win32icon:${ico}`, `/out:${path.join(out, 'DataCorp.exe')}`, '/reference:System.Windows.Forms.dll', ...files.map(f => `/resource:${f},${path.relative(dist, f).replaceAll('\\', '/')}`), path.join(import.meta.dirname, 'DataCorp.cs')], { stdio: 'inherit' });
console.log(`release/DataCorp.exe, ${(fs.statSync(path.join(out, 'DataCorp.exe')).size / 1e6).toFixed(1)} MB`);
