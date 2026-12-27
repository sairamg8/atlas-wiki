import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

/** CSS readers shared by the stylesheet tests. */

export const REPO_ROOT = path.resolve(import.meta.dirname, '..');

export function readCssTextWithImports(
  entryPath: string,
  seen = new Set<string>()
): string {
  const resolved = path.resolve(entryPath);
  if (seen.has(resolved)) return '';
  seen.add(resolved);
  const raw = fs.readFileSync(resolved, 'utf8');
  return raw.replace(
    /^\s*@import\s+["'](\.[^"']+)["']\s*;\s*$/gm,
    (_m, relImport: string) => {
      const target = path.resolve(path.dirname(resolved), relImport);
      return fs.existsSync(target) ? readCssTextWithImports(target, seen) : _m;
    }
  );
}

export function readCss(relPath: string): postcss.Root {
  const fullPath = path.join(REPO_ROOT, relPath);
  return postcss.parse(readCssTextWithImports(fullPath), { from: fullPath });
}
