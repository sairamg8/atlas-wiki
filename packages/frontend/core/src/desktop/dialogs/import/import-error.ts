export type ImportErrorState = {
  code: string;
  message: string;
  sourcePath?: string;
};

/** Without the names of the inner parts of the app that an error passed. */
function plainMessage(message: string) {
  const text = message.replace(
    /^Error invoking remote method '[^']*': (?:\w*Error: )*/,
    ''
  );
  return /zip error|invalid zip/i.test(text)
    ? 'This file cannot be read. It is not a zip file, or it is damaged.'
    : text;
}

export function toImportErrorState(error: unknown): ImportErrorState {
  const sourcePath =
    typeof error === 'object' &&
    error !== null &&
    'sourcePath' in error &&
    typeof error.sourcePath === 'string'
      ? error.sourcePath
      : undefined;
  if (error instanceof DOMException && error.name === 'AbortError') {
    return {
      code: 'cancelled',
      message: 'Import cancelled',
      sourcePath,
    };
  }
  if (error instanceof Error) {
    return {
      code: error.name || 'import-error',
      message: plainMessage(error.message) || 'Unknown error occurred',
      sourcePath,
    };
  }
  return {
    code: 'unknown',
    message: 'Unknown error occurred',
    sourcePath,
  };
}
