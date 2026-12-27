import test from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import { readCss } from './cssFiles.ts';

test('Item 4: responsive.css and android-ui.css exclude .river-heatmap-cell from min-height: 44px without !important', () => {
  const responsiveRoot = readCss('src/styles/app/responsive.css');
  const androidRoot = readCss('src/styles/app/android-ui.css');
  const featureRoot = readCss('src/styles/app/feature-content.css');

  const assertButtonTouchRuleExcluded = (
    root: postcss.Root,
    fileLabel: string
  ) => {
    let checkedRules = 0;
    root.walkRules(rule => {
      const hasButtonMinHeight = rule.nodes.some(
        n =>
          n.type === 'decl' &&
          n.prop === 'min-height' &&
          (n.value.trim() === '44px' || n.value.trim() === '34px')
      );
      if (!hasButtonMinHeight) return;
      for (const sel of rule.selectors) {
        const isGenericButtonOrRoleRule =
          /^\.app-root(?:\.is-android-ui)?\s+(?:button|\[role=["']button["']\])/.test(
            sel.trim()
          );
        if (isGenericButtonOrRoleRule) {
          checkedRules++;
          assert.ok(
            sel.includes(':not(.river-heatmap-cell)'),
            `${fileLabel} selector "${sel}" sets min-height without excluding :not(.river-heatmap-cell)`
          );
        }
      }
      rule.walkDecls(decl => {
        assert.equal(
          Boolean(decl.important),
          false,
          `${fileLabel} must not use !important on ${decl.prop}`
        );
      });
    });
    assert.ok(
      checkedRules >= 2,
      `${fileLabel} expected at least 2 button/[role="button"] touch-height rules`
    );
  };

  assertButtonTouchRuleExcluded(responsiveRoot, 'responsive.css');
  assertButtonTouchRuleExcluded(androidRoot, 'android-ui.css');

  // Also ensure android-ui generic button position/press-scale rules exclude .river-heatmap-cell
  androidRoot.walkRules(rule => {
    const setsScaleOrPos = rule.nodes.some(
      n =>
        n.type === 'decl' &&
        ((n.prop === 'position' && n.value === 'relative') ||
          (n.prop === 'transform' && n.value.includes('scale(0.97)')))
    );
    if (!setsScaleOrPos) return;
    for (const sel of rule.selectors) {
      if (
        sel.includes('.app-root.is-android-ui button') ||
        sel.includes('.app-root.is-android-ui [role="button"]')
      ) {
        assert.ok(
          sel.includes(':not(.river-heatmap-cell)'),
          `android-ui.css selector "${sel}" should exclude :not(.river-heatmap-cell)`
        );
      }
    }
  });

  // Verify .river-heatmap-cell itself preserves 1:1 aspect ratio and min-height/min-width 0 without !important
  let foundCellRule = false;
  featureRoot.walkRules(rule => {
    if (!rule.selectors.includes('.river-heatmap-cell')) return;
    foundCellRule = true;
    const decls = new Map<string, { value: string; important: boolean }>();
    rule.walkDecls(decl => {
      decls.set(decl.prop, {
        value: decl.value.trim(),
        important: decl.important,
      });
    });
    assert.equal(decls.get('aspect-ratio')?.value, '1 / 1');
    assert.equal(decls.get('min-height')?.value, '0');
    assert.equal(decls.get('min-width')?.value, '0');
    assert.equal(Boolean(decls.get('min-height')?.important), false);
    assert.equal(Boolean(decls.get('min-width')?.important), false);
  });
  assert.equal(
    foundCellRule,
    true,
    'feature-content.css must define .river-heatmap-cell'
  );
});

test('Android hit-area ::after targets have tag-agnostic position: relative and consistent button radii', () => {
  const touchRoot = readCss('src/styles/app/android-ui/touch-top-chrome.css');
  const androidRoot = readCss('src/styles/app/android-ui.css');

  let hasTagAgnosticHitAreaPos = false;
  touchRoot.walkRules(rule => {
    const setsRel = rule.nodes.some(
      n =>
        n.type === 'decl' &&
        n.prop === 'position' &&
        n.value.trim() === 'relative'
    );
    if (!setsRel) return;
    if (
      rule.selectors.some(
        s =>
          s.includes('.pill-btn') &&
          s.includes('.icon-btn') &&
          !/\bbutton:/.test(s.split('.pill-btn')[0] ?? '')
      )
    ) {
      hasTagAgnosticHitAreaPos = true;
    }
  });
  assert.equal(
    hasTagAgnosticHitAreaPos,
    true,
    'touch-top-chrome.css must apply position: relative to tag-agnostic .pill-btn/.icon-btn hit-area targets'
  );

  const forbiddenPillTargets = [
    '.primary-btn',
    '.pill-btn',
    '.icon-btn',
    '.select-pill',
    '.status-select',
    '.key-badge',
  ];
  androidRoot.walkRules(rule => {
    const sets999 = rule.nodes.some(
      n =>
        n.type === 'decl' &&
        n.prop === 'border-radius' &&
        n.value.trim() === '999px'
    );
    if (!sets999) return;
    for (const sel of rule.selectors) {
      for (const cls of forbiddenPillTargets) {
        assert.equal(
          sel.includes(cls),
          false,
          `android-ui.css must not force border-radius: 999px on ${cls} (matched selector: "${sel}")`
        );
      }
    }
  });
});
