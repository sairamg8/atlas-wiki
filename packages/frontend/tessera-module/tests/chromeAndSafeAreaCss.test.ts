import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, readCss } from './cssFiles.ts';

test('.focus-popover-close keeps absolute positioning (touch-top-chrome.css)', () => {
  // Atlas: the .atlas-focus-portal-host half lived in the old shell's panes.css (not in this repo).
  // touch-top-chrome.css was split; top-chrome.css holds its second half.
  const touchRoots = [
    readCss('src/styles/app/android-ui/touch-top-chrome.css'),
    readCss('src/styles/app/android-ui/top-chrome.css'),
  ];

  let excludesFocusPopoverClose = true;
  for (const touchRoot of touchRoots)
    touchRoot.walkRules(rule => {
      const setsRel = rule.nodes.some(
        n =>
          n.type === 'decl' &&
          n.prop === 'position' &&
          n.value.trim() === 'relative'
      );
      if (!setsRel) return;
      for (const sel of rule.selectors) {
        if (
          (sel.includes('.icon-btn') || sel.includes('button:')) &&
          !sel.includes(':not(.focus-popover-close)')
        ) {
          excludesFocusPopoverClose = false;
        }
      }
    });
  assert.equal(
    excludesFocusPopoverClose,
    true,
    'touch-top-chrome.css position: relative rules must exclude .focus-popover-close'
  );
});

test('short landscape viewports hide .top-chrome and scroll .zen-sheet even without .is-android-ui', () => {
  const root = readCss('src/styles/app/responsive/mobile-touch-zen.css');
  let hidesTopChrome = false;
  let scrollsZenSheet = false;
  let fullWidthCompact = false;
  root.walkAtRules('media', atRule => {
    const params = atRule.params.replace(/\s+/g, ' ').trim();
    if (params === '(max-height: 500px)') {
      atRule.walkRules(rule => {
        if (
          rule.selectors.includes('.app-root.has-zen-editor .top-chrome') &&
          rule.nodes.some(
            n =>
              n.type === 'decl' &&
              n.prop === 'display' &&
              n.value.trim() === 'none'
          )
        ) {
          hidesTopChrome = true;
        }
        if (
          rule.selectors.includes('.zen-sheet') &&
          rule.nodes.some(
            n =>
              n.type === 'decl' &&
              n.prop === 'overflow-y' &&
              n.value.trim() === 'auto'
          )
        ) {
          scrollsZenSheet = true;
        }
      });
    }
    if (params === '(max-height: 500px) and (max-width: 960px)') {
      atRule.walkRules(rule => {
        if (
          rule.selectors.includes('.zen-sheet') &&
          rule.nodes.some(
            n =>
              n.type === 'decl' && n.prop === 'inset' && n.value.trim() === '0'
          )
        ) {
          fullWidthCompact = true;
        }
      });
    }
  });
  assert.equal(
    hidesTopChrome,
    true,
    'mobile-touch-zen.css must hide .app-root.has-zen-editor .top-chrome under @media (max-height: 500px)'
  );
  assert.equal(
    scrollsZenSheet,
    true,
    'mobile-touch-zen.css must set .zen-sheet overflow-y: auto under @media (max-height: 500px)'
  );
  assert.equal(
    fullWidthCompact,
    true,
    'mobile-touch-zen.css must expand .zen-sheet to inset: 0 under @media (max-height: 500px) and (max-width: 960px)'
  );
});

test('Android nav horizontal safe-area insets are ordered right-then-left and modal-card avoids 100dvh overflow', () => {
  const navCss = fs.readFileSync(
    path.join(REPO_ROOT, 'src/styles/app/android-ui/nav-fab-focus.css'),
    'utf8'
  );
  const rightIdx = navCss.indexOf('safe-area-inset-right');
  const leftIdx = navCss.indexOf('safe-area-inset-left');
  assert.ok(
    rightIdx > 0 && leftIdx > 0 && rightIdx < leftIdx,
    '.android-bottom-nav padding shorthand must place safe-area-inset-right before safe-area-inset-left'
  );
  // Create now sits inside the navigation height, including the gesture inset.
  assert.match(
    navCss,
    /\.android-fab \{[^}]*bottom:\s*calc\(\s*var\(--android-nav-padding, 5px\) \+ env\(safe-area-inset-bottom, 0px\)\s*\)[^}]*height: var\(--android-nav-item-height\)/,
    'Create must stay within the navigation bar'
  );
  assert.match(
    navCss,
    /\.toast-pill\.is-remote-completion \{[^}]*bottom:\s*calc\(\s*var\(--android-nav-height\) \+ 14px \+ env\(safe-area-inset-bottom, 0px\)/,
    'the remote-completion toast must clear the full navigation bar and Create'
  );
  const sheetsCss = fs.readFileSync(
    path.join(REPO_ROOT, 'src/styles/app/android-ui/sheets-and-dialogs.css'),
    'utf8'
  );
  assert.ok(
    sheetsCss.includes('max-height: calc(100% - 20px)'),
    '.modal-card must constrain max-height relative to its inset-padded backdrop'
  );
});
