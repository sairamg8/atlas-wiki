import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ProjectRoot } from '@affine-tools/utils/path';
import { Package } from '@affine-tools/utils/workspace';
import { runCli } from '@magic-works/i18n-codegen';
import { glob } from 'glob';

const isDev = process.argv.includes('--dev');
const shouldCleanup = process.argv.includes('--cleanup');

const i18nPkg = new Package('@affine/i18n');
const resourcesDir = i18nPkg.join('src', 'resources').toString();

function readResource(lang: string): Record<string, string> {
  const filePath = `${resourcesDir}/${lang}.json`;
  const fileContent = JSON.parse(readFileSync(filePath, 'utf-8'));
  return fileContent;
}

function writeResource(lang: string, resource: Record<string, string>) {
  const filePath = `${resourcesDir}/${lang}.json`;
  writeFileSync(filePath, JSON.stringify(resource, null, 2) + '\n');
}

async function cleanupResources() {
  const files = await glob('{packages,blocksuite}/**/src/**/*.{js,tsx,ts}', {
    ignore: [
      '**/node_modules/**',
      '**/packages/frontend/i18n/src/resources/*',
      '**/packages/frontend/i18n/src/i18n.gen.ts',
      '**/dist/**',
      '**/lib/**',
    ],
    nodir: true,
    cwd: ProjectRoot.toString(),
    absolute: true,
  });

  const filesWithContent = files.map(file => {
    return {
      path: file,
      content: readFileSync(file, 'utf8'),
    };
  });

  const dynamicPrefixes = new Set<string>();
  const templatePrefixRegex = /`([a-z][\w.-]*\.[\w.-]*)\$\{/gi;
  const concatPrefixRegex = /['"](com\.affine\.[^'"]*?\.)['"]\s*\+/g;
  const addDynamicPrefix = (rawPrefix: string) => {
    let prefix = rawPrefix;
    if (!prefix.endsWith('.')) {
      const lastDot = prefix.lastIndexOf('.');
      if (lastDot === -1) {
        return;
      }
      prefix = prefix.slice(0, lastDot + 1);
    }
    dynamicPrefixes.add(prefix);
  };

  const quoted = new Set<string>();
  for (const file of filesWithContent) {
    for (const [, text] of file.content.matchAll(
      /(?=['"`]([^'"`\n]+)['"`])/g
    )) {
      quoted.add(text);
    }
    templatePrefixRegex.lastIndex = 0;
    concatPrefixRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = templatePrefixRegex.exec(file.content)) !== null) {
      addDynamicPrefix(match[1]);
    }
    while ((match = concatPrefixRegex.exec(file.content)) !== null) {
      addDynamicPrefix(match[1]);
    }
  }

  const resources = readdirSync(resourcesDir)
    .filter(file => file.endsWith('.json'))
    .reduce(
      (langs, file) => {
        const lang = parse(file).name;
        langs[lang] = readResource(lang);
        return langs;
      },
      {} as Record<string, Record<string, string>>
    );

  const candidateKeys = new Set<string>();

  for (const resource of Object.values(resources)) {
    Object.keys(resource).forEach(key => {
      if (!key.startsWith('com.affine.payment.modal.')) {
        candidateKeys.add(key);
      }
    });
  }

  const unusedKeys = Array.from(candidateKeys).filter(key => {
    const lastDot = key.lastIndexOf('.');
    const keyPrefix = lastDot === -1 ? '' : key.slice(0, lastDot + 1);
    if (keyPrefix && dynamicPrefixes.has(keyPrefix)) {
      return false;
    }
    // The code names a plural without its ending.
    const plural = key.replace(/_(zero|one|two|few|many|other)$/, '');
    return !quoted.has(key) && !quoted.has(plural);
  });

  if (unusedKeys.length === 0) {
    return;
  }

  const unusedKeySet = new Set(unusedKeys);

  for (const [lang, resource] of Object.entries(resources)) {
    let changed = false;
    for (const key of Object.keys(resource)) {
      if (unusedKeySet.has(key)) {
        delete resource[key];
        changed = true;
      }
    }
    if (changed) {
      writeResource(lang, resource);
    }
  }
}

function calcCompletenesses() {
  const langs = readdirSync(resourcesDir)
    .filter(file => file.endsWith('.json'))
    .reduce(
      (langs, file) => {
        const lang = parse(file).name;
        langs[lang] = readResource(lang);
        return langs;
      },
      {} as Record<string, Record<string, string>>
    );

  const base = Object.keys(langs.en).length;

  const completenesses = {};

  for (const key in langs) {
    const [langPart, variantPart] = key.split('-');

    const completeness = Object.keys(
      variantPart ? { ...langs[langPart], ...langs[key] } : langs[key]
    ).length;

    completenesses[key] = Math.min(
      Math.ceil(/* avoid 0% */ (completeness / base) * 100),
      100
    );
  }

  writeFileSync(
    i18nPkg.join('src', 'i18n-completenesses.json').toString(),
    JSON.stringify(completenesses, null, 2) + '\n'
  );
}

function i18nnext() {
  runCli(
    {
      config: fileURLToPath(new URL('./.i18n-codegen.json', import.meta.url)),
      watch: isDev,
    },
    error => {
      console.error(error);
      if (!isDev) {
        process.exit(1);
      }
    }
  );
}

// Atlas: the server (and its USER_FRIENDLY_ERRORS) is removed; the error.* keys
// already in resources/en.json are kept as they are.
if (shouldCleanup) {
  await cleanupResources();
}
i18nnext();
calcCompletenesses();
