/** A title as the name of a file: no folder and nothing that Windows refuses. */
export const fileNameOf = (title: string) =>
  title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Untitled';
