import { type BundledLanguageInfo, bundledLanguagesInfo } from 'shiki';

/** A drawing made of characters has nothing to highlight: its grammar is empty. */
const ASCII_LANGUAGE: BundledLanguageInfo = {
  id: 'ascii',
  name: 'ASCII',
  import: () =>
    Promise.resolve({
      default: [
        {
          name: 'ascii',
          scopeName: 'text.ascii',
          patterns: [],
          repository: {},
        },
      ],
    }),
};

export const CODE_BLOCK_LANGUAGES: BundledLanguageInfo[] = [
  ASCII_LANGUAGE,
  ...bundledLanguagesInfo,
];
