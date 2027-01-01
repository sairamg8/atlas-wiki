import { type BlockStdScope, type UIEventHandler } from '@blocksuite/std';

import { textFormatConfigs } from '../command/index.js';

export const textFormatKeymap = (std: BlockStdScope) => {
  const keymap: Record<string, UIEventHandler> = {};
  for (const config of textFormatConfigs) {
    if (!config.hotkey) continue;
    const handler: UIEventHandler = ctx => {
      if (std.store.readonly) return;

      const allowed = config.textChecker?.(std.host) ?? true;
      if (!allowed) return;

      const event = ctx.get('keyboardState').raw;
      event.stopPropagation();
      event.preventDefault();

      config.action(std.host);
      return true;
    };
    keymap[config.hotkey] = handler;
    for (const alias of config.aliases ?? []) keymap[alias] = handler;
  }
  return keymap;
};
