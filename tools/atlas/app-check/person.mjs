// What a person does in the app, and everything they would see again later.
import { sleep, until } from './desktop.mjs';

/** Services of the app by name, for reading; everything written goes through the screens. */
const giveServices = page =>
  page.evaluate(() => {
    globalThis.service ??= name => {
      const { framework } = globalThis.currentWorkspace.scope;
      for (const kinds of framework.collection.components.values())
        for (const key of kinds.keys())
          if (key.startsWith(name) && /^\d*~?$/.test(key.slice(name.length)))
            return framework.getRaw({
              identifierName: key,
              variant: 'default',
            });
      throw new Error('No service ' + name);
    };
  });

export async function ready(page) {
  await until('workspace', () =>
    page.evaluate(() => !!globalThis.currentWorkspace)
  );
  await giveServices(page);
  // Before the menu is there, the app still opens its last page.
  await page.getByTestId('settings-modal-trigger').first().waitFor();
}

export async function goTo(page, path) {
  await page.evaluate(
    to => service('WorkbenchService').workbench.open(to),
    path
  );
  await sleep(500);
}

/** A question of the app can lie over the page. */
async function notNow(page) {
  const button = page.getByRole('button', { name: 'Not now' });
  if (await button.count()) await button.first().click();
}

export async function signIn(page) {
  const start = page.getByRole('button', { name: 'Sign in with Google' });
  await start.click();
  await page
    .getByRole('button', { name: /sign in|connect/i })
    .last()
    .click();
}

export async function createWorkspace(page, name) {
  await page.getByRole('button', { name: 'Create workspace' }).last().click();
  await page.getByTestId('first-workspace-name').fill(name);
  await page.getByTestId('first-workspace-create').click();
  await page.waitForURL(/\/workspace\/[^/]+\/.+/, { timeout: 20_000 });
  await ready(page);
}

export async function writeDoc(page, title, text) {
  await page.getByTestId('sidebar-new-page-button').click();
  const line = page.locator('doc-title .inline-editor').last();
  await line.click();
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
  await page.keyboard.type(text);
  await until('text of the doc', () =>
    page.locator('affine-paragraph').filter({ hasText: text }).count()
  );
}

const newTodo = page => page.getByLabel('New todo title').first();

export async function addTodo(page, title) {
  await notNow(page);
  await goTo(page, '/todos');
  await newTodo(page).fill(title);
  await newTodo(page).press('Enter');
  await page.getByText(title).first().waitFor();
}

export async function addHabit(page, name) {
  await goTo(page, '/habits');
  await notNow(page);
  await page.getByTestId('habit-new').last().click();
  const form = page.locator('[role=dialog]').last();
  await form.locator('input[type=text]').first().fill(name);
  await form
    .getByRole('button', { name: /^(Save|Add|Create)/ })
    .last()
    .click();
  await form.waitFor({ state: 'detached' });
  await page
    .locator(`button[aria-label^="${name}, "]:not([disabled])`)
    .last()
    .click();
}

/** A whiteboard with a shape, a folder, a tag and a favourite. */
export async function addTheRest(page) {
  await page.evaluate(() => {
    const docs = service('DocsService');
    const { folderTree } = service('OrganizeService');
    const root = folderTree.rootFolder;
    const letter = docs.list.docs$.value.find(
      doc => doc.title$.value === 'Letter'
    );
    const folder = root.createFolder('Papers', root.indexAt('before'));
    folderTree.folderNode$(folder).value.createLink('doc', letter.id, 'a0');
    service('TagService').tagList.createTag('home', 'red');
    service('FavoriteService').favoriteList.add('doc', letter.id);
    const board = docs.createDoc({ title: 'Plan', primaryMode: 'edgeless' });
    service('WorkbenchService').workbench.openDoc({
      docId: board.id,
      mode: 'edgeless',
    });
  });
  const board = page.locator('affine-edgeless-root');
  await board.waitFor();
  await sleep(700);
  await board.click({ position: { x: 400, y: 60 } });
  await page.keyboard.press('s');
  const box = await board.boundingBox();
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 380, box.y + 300, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
}

/** Everything the person has, one line for each thing. */
export const readAll = page =>
  page.evaluate(async () => {
    const { list } = service('DocsService');
    const title = id => list.doc$(id).value?.title$.value;
    const lines = [];
    for (const record of list.docs$.value) {
      const { doc, release } = service('DocsService').open(record.id);
      await doc.waitForSyncReady();
      const store = doc.blockSuiteDoc.getStore?.() ?? doc.blockSuiteDoc;
      const text = [];
      const walk = block => {
        const words = (block.props?.text ?? block.text)?.toString() ?? '';
        text.push(`${block.flavour}:${words}`);
        block.children.forEach(walk);
      };
      if (store.root) walk(store.root);
      const shapes = (
        store.getBlocksByFlavour('affine:surface')[0]?.model.elementModels ?? []
      ).map(shape => shape.type);
      release();
      lines.push(
        `doc ${title(record.id)} ${record.primaryMode$.value} ${text.join(' ')} ${shapes}`
      );
    }
    const folders = (node, path) => {
      for (const child of node.sortedChildren$.value) {
        const type = child.type$.value;
        const name =
          type === 'folder' ? child.name$.value : title(child.data$.value);
        lines.push(`folder ${path}/${name}`);
        if (type === 'folder') folders(child, `${path}/${name}`);
      }
    };
    folders(service('OrganizeService').folderTree.rootFolder, '');
    for (const tag of service('TagService').tagList.tagMetas$.value)
      lines.push(`tag ${tag.name ?? tag.title}`);
    for (const item of service('FavoriteService').favoriteList.sortedList$
      .value)
      lines.push(`favourite ${title(item.id)}`);
    for (const { name, notes, plans, done } of service('HabitsService').habits$
      .value)
      lines.push(
        `habit ${name} ${notes} ${JSON.stringify(plans)} done ${[...done]}`
      );
    const todos = JSON.parse(
      localStorage.getItem('tessera_flow_snapshot_v1') ?? '{"items":[]}'
    );
    for (const todo of todos.items) {
      // An empty field can also be left out.
      const fields = Object.entries(todo).filter(([, value]) => value !== null);
      if (todo.title) lines.push(`todo ${JSON.stringify(fields.sort())}`);
    }
    return lines.sort();
  });

async function openSettings(page, tab) {
  await page.getByTestId('settings-modal-trigger').first().click();
  const list = page.getByTestId('settings-sidebar');
  await list.getByText(tab, { exact: true }).first().click();
  return page.locator('[role=dialog]').last();
}

/** Waits until a person can see and press it: not cut off, nothing over it. */
export async function seen(what, place) {
  let problem = 'is missing';
  await until(
    what,
    async () => {
      if (!(await place.count())) return false;
      problem = 'cannot be seen';
      return place.first().evaluate(element => {
        const box = element.getBoundingClientRect();
        const top = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2
        );
        return element.contains(top);
      });
    },
    8000
  ).catch(() => {
    throw new Error(`On the screen: ${what} ${problem}`);
  });
}

/** Each screen of Atlas has to be there with its content. */
export async function lookAtScreens(page, { email, version, todo, habit }) {
  const sidebar = page.getByTestId('app-sidebar');
  await goTo(page, '/all');
  for (const name of ['Todos', 'Habits', 'Canvas', 'Journals', 'All docs'])
    await seen(
      `${name} in the sidebar`,
      sidebar.getByText(name, { exact: true })
    );
  await sidebar.getByText('Todos', { exact: true }).first().click();
  await seen('the todo', page.getByText(todo));
  await sidebar.getByText('Habits', { exact: true }).first().click();
  await seen('the habit', page.getByTestId('habits-page').getByText(habit));
  await goTo(page, '/canvas');
  await seen('the canvas page', page.getByTestId('canvas-page'));
  let settings = await openSettings(page, 'Todos');
  await seen('settings of todos', settings.getByText('Focus & Alerts'));
  await page.keyboard.press('Escape');
  settings = await openSettings(page, 'Storage');
  await seen('Google account', settings.getByText(email));
  await page.keyboard.press('Escape');
  settings = await openSettings(page, 'About Atlas Wiki');
  await seen('the version', settings.getByText(version, { exact: true }));
  await page.keyboard.press('Escape');
}
