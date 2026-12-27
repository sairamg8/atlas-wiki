import type { StorageConstructor } from '..';
import { GDriveBlobStorage } from './blob';
import { GDriveDocStorage } from './doc';

export * from './api';
export * from './blob';
export * from './doc';
export * from './drive-client';
export * from './workspaces';

export const gdriveStorages = [
  GDriveDocStorage,
  GDriveBlobStorage,
] satisfies StorageConstructor[];
