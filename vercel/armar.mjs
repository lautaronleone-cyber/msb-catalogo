// Vercel lo corre en cada publicación: copia el catálogo a public/ y le suma los pedidos por encargo.
// El index.html del repo no se modifica, así el bot de stock lo puede reescribir sin perder nada.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('public', { recursive: true, force: true });
mkdirSync('public');
cpSync('img', 'public/img', { recursive: true });
cpSync('vercel/encargo.js', 'public/encargo.js');
const html = readFileSync('index.html', 'utf8');
const fin = html.lastIndexOf('</body>');
if (fin < 0) throw new Error('index.html no tiene </body>');
writeFileSync('public/index.html', html.slice(0, fin) + '<script src="encargo.js"></script>' + html.slice(fin));
console.log('Catálogo listo con pedidos por encargo');
