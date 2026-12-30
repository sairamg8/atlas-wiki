import { useEffect, useState } from 'react';

/**
 * The folder just made, for the render that first shows it: its name is asked for once, and not
 * again when the folder comes back from the trash.
 */
export function useNewFolderId(shown: readonly { id: string | null }[]) {
  const [newFolderId, setNewFolderId] = useState<string | null>(null);
  useEffect(() => {
    if (newFolderId && shown.some(({ id }) => id === newFolderId))
      setNewFolderId(null);
  }, [newFolderId, shown]);
  return [newFolderId, setNewFolderId] as const;
}
