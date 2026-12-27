/**
 * Electron wraps main-process errors: "Error invoking remote method
 * 'affine-ipc-api': Error: <message>". Returns only the message.
 */
export function ipcErrorText(error: unknown, fallback: string) {
  return (error instanceof Error ? error.message : fallback).replace(
    /^Error invoking remote method '[^']*': (?:\w*Error: )?/,
    ''
  );
}
