import { LiveData, Store } from '@toeverything/infra';

import type { WorkspaceDBService } from '../../db';
import type { TemplateDocSettings } from '../type';

export class TemplateDocSettingStore extends Store {
  private readonly key = 'templateDoc';

  constructor(private readonly dbService: WorkspaceDBService) {
    super();
  }

  watchIsLoading() {
    return this.dbService.userdataDB$
      .map(db => LiveData.from(db.settings.isLoading$, false))
      .flat();
  }

  watchSetting() {
    return this.dbService.userdataDB$
      .map(db => LiveData.from(db.settings.find$(), []))
      .flat()
      .map(rows => {
        // Keep the original record as a fallback for existing workspaces.
        const legacy = rows.find(row => row.key === this.key);
        const settings: TemplateDocSettings = { ...legacy?.value };
        for (const field of [
          'pageTemplateId',
          'journalTemplateId',
          'enablePageTemplate',
        ] as const) {
          const override = rows.find(row => row.key === this.key + '.' + field);
          if (override) {
            delete settings[field];
            Object.assign(settings, override.value);
          }
        }
        return settings;
      });
  }

  watchSettingKey<T extends keyof TemplateDocSettings>(key: T) {
    return this.watchSetting().map(settings => settings[key]);
  }

  updateSetting<T extends keyof TemplateDocSettings>(
    key: T,
    value: TemplateDocSettings[T]
  ) {
    const db = this.dbService.userdataDB$.value;
    // Separate Yjs records merge independently. An empty override clears a legacy ID.
    db.settings.create({
      key: this.key + '.' + key,
      value: value === undefined ? {} : { [key]: value },
    });
  }
}
