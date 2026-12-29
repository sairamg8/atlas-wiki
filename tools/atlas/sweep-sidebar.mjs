import {
  closeAll,
  createWorkspace,
  open,
  profile,
  sleep,
  step,
} from './lib.mjs';

const p = await open(await profile({ height: 1100 }), '/');
globalThis.shot = p;
const side = p.getByTestId('app-sidebar');
const section = name => p.getByTestId(`navigation-panel-${name}`);
const unfold = async name => {
  const folded = await section(name).getAttribute('data-collapsed');
  if (folded !== 'true') return;
  await section(name)
    .getByTestId('category-divider-collapse-button')
    .first()
    .click();
  await sleep(250);
};
const menu = async (row, entry) => {
  await side.getByText(row, { exact: true }).last().click({ button: 'right' });
  await p.getByRole('menuitem', { name: entry }).last().click();
  await sleep(300);
};
const rename = async (row, name) => {
  await menu(row, 'Rename');
  await p.keyboard.press('Control+a');
  await p.keyboard.type(name);
  await p.keyboard.press('Enter');
  await sleep(300);
};
const names = () =>
  p.evaluate(() => {
    const folders = __svc('OrganizeService').folderTree.rootFolder;
    return [
      ...folders.children$.value.map(folder => folder.name$.value),
      ...__svc('TagService').tagList.tags$.value.map(tag => tag.value$.value),
      ...[...__svc('CollectionService').collections$.value.values()].map(
        collection => collection.name$.value
      ),
    ].join();
  });

try {
  await p.getByRole('button', { name: 'Create workspace' }).last().waitFor();
  await createWorkspace(p);
  await section('tags').waitFor();
  await sleep(1500);
  await p.evaluate(() => {
    const folders = __svc('OrganizeService').folderTree.rootFolder;
    folders.createFolder('Box', folders.indexAt('before'));
    __svc('TagService').tagList.createTag('work', 'red');
    __svc('CollectionService').createCollection({ name: 'Picks' });
  });
  await unfold('tags');
  await unfold('collections');

  await step('SH12', 'a name of only spaces keeps the old one', async () => {
    for (const row of ['Box', 'work', 'Picks']) await rename(row, '   ');
    const now = await names();
    return { ok: now === 'Box,work,Picks', note: now };
  });

  await step('SH13', 'deleting a tag asks first', async () => {
    await menu('work', 'Delete');
    const kept = await names();
    await p.getByRole('button', { name: 'Cancel' }).last().click();
    await sleep(300);
    await menu('work', 'Delete');
    await p
      .locator('[role=dialog] button')
      .filter({ hasText: 'Delete' })
      .click();
    await sleep(300);
    const gone = await names();
    return {
      ok: kept === 'Box,work,Picks' && gone === 'Box,Picks',
      note: `${kept} then ${gone}`,
    };
  });
} finally {
  await closeAll();
}
