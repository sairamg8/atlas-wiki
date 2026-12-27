import { Service } from '@toeverything/infra';

import type { WorkspaceMetadata } from '../metadata';
import type { WorkspaceProfileCacheStore } from '../stores/profile-cache';
import type { WorkspaceFlavoursService } from './flavours';
import type { WorkspaceRepositoryService } from './repo';

export class WorkspaceDestroyService extends Service {
  constructor(
    private readonly flavoursService: WorkspaceFlavoursService,
    private readonly workspaceRepo: WorkspaceRepositoryService,
    private readonly profileCache: WorkspaceProfileCacheStore
  ) {
    super();
  }

  deleteWorkspace = async (metadata: WorkspaceMetadata) => {
    const provider = this.flavoursService.flavours$.value.find(
      p => p.flavour === metadata.flavour
    );
    if (!provider) {
      throw new Error(`Unknown workspace flavour: ${metadata.flavour}`);
    }
    await this.workspaceRepo.closeWorkspace(metadata);
    this.profileCache.setProfileCache(metadata, {});
    return provider.deleteWorkspace(metadata.id);
  };
}
