import '@tessera/module/styles/tokens.css';
import '@tessera/module/styles/app.css';
import '@affine/core/desktop/pages/workspace/todos/theme.css';

import { notify } from '@affine/component';
import { TodosGlobalSettings } from '@tessera/module/components/TodosGlobalSettings';

import * as styles from './style.css';

const toast = (message: string) => notify({ title: message });

/**
 * The Todos settings component and its CSS (scoped to `.atlas-scope-tessera`
 * at build time). Lazy-loaded from ./index so the Todos stylesheet only loads
 * when this tab opens.
 */
export default function TodosSettingsPanel() {
  return (
    <div className={`atlas-scope-tessera ${styles.scope}`}>
      <TodosGlobalSettings onShowToast={toast} />
    </div>
  );
}
