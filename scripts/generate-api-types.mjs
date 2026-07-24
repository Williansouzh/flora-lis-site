import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import openapiTS, { astToString, COMMENT_HEADER } from 'openapi-typescript';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const schemaPath = resolve(projectRoot, 'api/openapi/v1.json');
const outputPath = resolve(projectRoot, 'types/generated/api-v1.d.ts');
const checkOnly = process.argv.includes('--check');

const ast = await openapiTS(pathToFileURL(schemaPath), {
  alphabetize: true,
  emptyObjectsUnknown: true,
});
const generated = `${COMMENT_HEADER}${astToString(ast)}`;

if (checkOnly) {
  let current = '';
  try {
    current = await readFile(outputPath, 'utf8');
  } catch {
    // A mensagem única abaixo cobre tanto artefato ausente quanto divergente.
  }

  if (current !== generated) {
    throw new Error(
      'types/generated/api-v1.d.ts está desatualizado. Execute `pnpm api:types:generate`.',
    );
  }
} else {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, generated, 'utf8');
  process.stdout.write(`Tipos da API atualizados em ${outputPath}\n`);
}
