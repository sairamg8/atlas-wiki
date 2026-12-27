import { SettingHeader } from '@affine/component/setting-components';
import { lazy, Suspense } from 'react';

const TodosSettingsPanel = lazy(() => import('./panel'));

/**
 * Atlas: Global Settings › Todos. The settings that used to be a view inside
 * Todos (reminders, focus tones, Android permissions, media, layout), so every
 * setting is in one place. Works whether or not Todos is open.
 */
export const TodosSettings = () => {
  return (
    <>
      <SettingHeader
        title="Todos"
        subtitle="Reminders, focus tones, media and layout for Todos."
      />
      <Suspense fallback={null}>
        <TodosSettingsPanel />
      </Suspense>
    </>
  );
};
