import { DocxTransformer } from '@blocksuite/affine-widget-linked-doc';
import { Schema } from '@blocksuite/store';
import { TestWorkspace } from '@blocksuite/store/test';
import * as fflate from 'fflate';
import { expect, test } from 'vitest';

import { AffineSchemas } from '../../schemas.js';
import { testStoreExtensions } from '../utils/store.js';

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const office = 'http://schemas.openxmlformats.org';

function docx(text: string) {
  const files = {
    '[Content_Types].xml': `<Types xmlns="${office}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${office}/package/2006/relationships"><Relationship Id="rId1" Type="${office}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `<w:document xmlns:w="${office}/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  };
  const zipped = Object.entries(files).map(([name, content]) => [
    name,
    fflate.strToU8(xml + content),
  ]);
  return new Blob([fflate.zipSync(Object.fromEntries(zipped)).slice()]);
}

test('a Word file is named like the file', async () => {
  const collection = new TestWorkspace();
  collection.storeExtensions = testStoreExtensions;
  collection.meta.initialize();
  const id = await DocxTransformer.importDocx({
    collection,
    schema: new Schema().register(AffineSchemas),
    imported: docx('Hello'),
    fileName: 'Report 2026',
    extensions: testStoreExtensions,
  });
  const doc = collection.getDoc(id ?? '');
  expect(doc?.meta?.title).toBe('Report 2026');
});
