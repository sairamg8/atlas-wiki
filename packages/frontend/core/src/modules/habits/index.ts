import type { Framework } from '@toeverything/infra';

import { WorkspaceDBService } from '../db';
import { WorkspaceScope } from '../workspace';
import { HabitsService } from './services/habits';

export * from './habit';
export { HabitsService } from './services/habits';
export * from './stats';

export function configureHabitsModule(framework: Framework) {
  framework.scope(WorkspaceScope).service(HabitsService, [WorkspaceDBService]);
}
