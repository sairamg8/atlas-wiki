import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

/**
 * Where AFFiNE's code shows what Atlas adds. An AFFiNE version that moves or
 * replaces one of these files can merge without a conflict and still drop a
 * screen. This test runs in every upgrade and downgrade and stops it then.
 */
const places: Record<string, string[]> = {
  'desktop/workbench-router.ts': [
    "path: '/todos'",
    "path: '/habits'",
    "path: '/canvas'",
    "path: '/home'",
  ],
  'desktop/pages/workspace/index.tsx': ['<WorkspaceLayout>'],
  'desktop/components/app-container/index.tsx': ['<RootAppSidebar />'],
  'components/root-app-sidebar/index.tsx': [
    '<AppSidebarTodosButton />',
    '<AppSidebarHabitsButton />',
    '<AppSidebarCanvasButton />',
  ],
  // Reminders, sync and the question about a new AFFiNE run on every page.
  'desktop/pages/root/index.tsx': [
    '<TodosProvider>',
    '<GDriveAutoSync',
    '<HabitAlarms />',
    '<AffineUpdatePrompt />',
  ],
  'desktop/dialogs/setting/general-setting/index.tsx': [
    '<TodosSettings />',
    '<BackupSettingPanel />',
  ],
  'desktop/dialogs/setting/general-setting/about/index.tsx': [
    '<UpdateSettings />',
    '<UpstreamSettings />',
  ],
  'desktop/dialogs/setting/workspace-setting/storage/index.tsx': [
    '<GDriveSyncPanel />',
    '<DesktopExportPanel',
  ],
};

it.each(Object.entries(places))('%s shows what Atlas adds', (file, parts) => {
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
    // A part that is only named in a comment is not shown.
    .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  for (const part of parts) expect(source).toContain(part);
});
