// Gera src/endpoints.ts a partir das rotas do backend. Rodar: node scripts/gerar-endpoints.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const backend = new URL('../../backend/src/', import.meta.url).pathname;
const server = readFileSync(join(backend, 'server.ts'), 'utf8');

// import xRoutes from './routes/arquivo' -> nome do arquivo
const imports = {};
for (const m of server.matchAll(/import\s+(?:\{\s*)?(\w+)(?:\s*\})?\s+from\s+'\.\/routes\/([\w.]+)'/g)) imports[m[1]] = m[2];
// app.use('/api/x', xRoutes)
const mounts = [];
for (const m of server.matchAll(/app\.use\('(\/api[^']*)',\s*(\w+)\)/g)) if (imports[m[2]]) mounts.push({ prefix: m[1], file: imports[m[2]] });

const MODULOS = {
  tutor: 'tutores', pet: 'pets', appointment: 'agenda', medicalRecordRoutes: 'prontuario', product: 'estoque',
  dashboard: 'painel', invoice: 'faturas', availability: 'agenda', service: 'servicos', communication: 'comunicacao',
  package: 'pacotes', inventory: 'estoque', vaccination: 'vacinas', prescription: 'receitas', financial: 'financeiro',
  sale: 'caixa/vendas', help: 'ajuda', cash: 'caixa', user: 'equipe', specialist: 'especialistas',
  clinicSettings: 'configuracoes', care: 'internacao/cirurgia',
};
const SKIP = /^\/api\/(auth|signup)/;

const out = [];
for (const { prefix, file } of mounts) {
  const base = file.replace(/\.routes$|\.ts$/g, '');
  let src;
  try { src = readFileSync(join(backend, 'routes', `${file.replace(/\.ts$/, '')}.ts`), 'utf8'); } catch { continue; }
  for (const m of src.matchAll(/(\w+)\.(get|post|put|patch|delete)\(\s*'([^']*)'/g)) {
    if (m[1] === 'tutorPetRoutes') continue; // montado em /api/tutors/:tutorId/pets (abaixo)
    const caminho = (prefix + (m[3] === '/' ? '' : m[3])).replace(/\/+/g, '/');
    if (SKIP.test(caminho)) continue;
    out.push({ modulo: MODULOS[base] || base, metodo: m[2].toUpperCase(), caminho });
  }
}
out.push({ modulo: 'pets', metodo: 'GET', caminho: '/api/tutors/:tutorId/pets' }, { modulo: 'pets', metodo: 'POST', caminho: '/api/tutors/:tutorId/pets' });
const unique = [...new Map(out.map((e) => [`${e.metodo} ${e.caminho}`, e])).values()];
writeFileSync(new URL('../src/endpoints.ts', import.meta.url),
  `// Gerado por scripts/gerar-endpoints.mjs a partir de backend/src/routes. Não editar à mão.\n` +
  `export interface Endpoint { modulo: string; metodo: string; caminho: string }\n` +
  `export const ENDPOINTS: Endpoint[] = ${JSON.stringify(unique, null, 1)};\n`);
console.log(`${unique.length} endpoints`);
