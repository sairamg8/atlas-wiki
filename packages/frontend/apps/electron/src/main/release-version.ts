export function newerRelease(current: string, tag: unknown) {
  if (typeof tag !== 'string' || !/^v\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(tag))
    return;
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(current)) return;
  const code = (version: string) =>
    version.split('.').reduce((n, part) => n * 1000 + Number(part), 0);
  const version = tag.slice(1);
  return code(version) > code(current) ? version : undefined;
}
