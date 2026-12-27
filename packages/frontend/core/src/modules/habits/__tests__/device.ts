import {
  createIdentifier,
  createORMClient,
  Framework,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import { EVERY_DAY, type HabitDraft } from '../habit';
import { HabitsService } from '../services/habits';

export const at = (...times: string[]) => times.map(time => ({ time }));
export const draft = (change: Partial<HabitDraft> = {}): HabitDraft => ({
  name: 'Medicine',
  notes: '',
  days: EVERY_DAY,
  times: at('09:00', '21:00'),
  leadMin: 0,
  everyMin: 10,
  ...change,
});

/** HabitsService over the real table schema and Yjs adapter. */
export function device() {
  const doc = new YDoc({ guid: 'habits' });
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => (guid === 'habits' ? doc : new YDoc({ guid })),
    })
  );
  const isLoading$ = new LiveData(false);
  const FakeDb = createIdentifier<object>('FakeWorkspaceDB');
  const framework = new Framework();
  framework
    .impl(FakeDb, { db: { habits: Object.assign(db.habits, { isLoading$ }) } })
    .service(HabitsService, [FakeDb as never]);
  const service = framework.provider().get(HabitsService);
  return { doc, service, one: () => service.habits$.value[0], isLoading$ };
}
