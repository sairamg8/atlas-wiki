import { describe, expect, test } from 'vitest';

import { renderAsciiSvg, toAsciiLines } from './ascii-svg';

const TREE = `my-project/
├── src/
│   └── java/   # Config & assets <xml>
└── target/`;

describe('toAsciiLines', () => {
  test('turns the lines of a tree into lines that aasvg can draw', () => {
    expect(toAsciiLines(TREE)).toBe(`my-project/
+-- src/
|   +-- java/   # Config & assets <xml>
+-- target/`);
  });

  test('turns boxes, round corners and their arrows', () => {
    expect(
      toAsciiLines(`┌───┐    ╭───╮
│ A │───►│ B │
└─┬─┘    ╰───╯
  │
  ▼
  C`)
    ).toBe(`+---+    .---.
| A |--->| B |
+-+-+    '---'
  |
  v
  C`);
  });

  test('keeps an arrow that is a part of the text', () => {
    const text = 'a → b ↓ c ► d';
    expect(toAsciiLines(text)).toBe(text);
  });

  test('gives an emoji and a Chinese character two cells', () => {
    expect(toAsciiLines('📁 │\n中 ▼\n── x')).toBe(
      '📁\u200b |\n中\u200b v\n-- x'
    );
  });
});

describe('renderAsciiSvg', () => {
  test('draws the lines and keeps every word', async () => {
    const svg = await renderAsciiSvg(TREE);

    expect(svg.match(/<path /g)?.length).toBeGreaterThanOrEqual(4);
    expect(svg).not.toMatch(/[\u2500-\u257f]/);
    expect(svg).toContain('>my-project/</text>');
    expect(svg).toContain('>java/</text>');
    expect(svg).toContain('># Config &amp; assets &lt;xml&gt;</text>');
  });

  test('never draws a part of a name as a line', async () => {
    const names = [
      '/usr/bin/',
      'b.ts',
      'x/',
      '.env',
      '[slug]/',
      "don't.md",
      '../lib/',
      'a,b/',
      '__init__.py',
      '(auth)/',
      'c++/',
      '*.log',
      'C:\\\\dir',
      '中文/',
    ];
    const svg = await renderAsciiSvg(
      names.map(name => `├── ${name}`).join('\n')
    );
    const words = Array.from(svg.matchAll(/<text [^>]*>([^<]*)</g), match =>
      match[1].replaceAll('\u200b', '')
    );

    expect(words).toEqual(names);
    // One line down and one to each name.
    expect(svg.match(/<path /g)).toHaveLength(names.length + 1);
  });

  test('still draws slanted lines and round corners', async () => {
    const svg = await renderAsciiSvg(`    A
   / \\
  /   \\
 B     C

 .---.
 | D |
 '---'`);
    const words = Array.from(svg.matchAll(/<text [^>]*>([^<]*)</g), m => m[1]);
    expect(words).toEqual(['A', 'B', 'C', 'D']);
  });

  test('makes a character as wide as its cell', async () => {
    expect(await renderAsciiSvg(TREE)).toContain('font: 13.33px monospace');
  });

  test('uses only styles that other programs can read', async () => {
    const svg = await renderAsciiSvg(TREE);
    expect(svg).not.toMatch(/var\(|light-dark\(/);
  });

  test('leaves no trace in the strings of the app', async () => {
    await renderAsciiSvg(TREE);
    const keys: string[] = [];
    for (const key in new Object('ab')) keys.push(key);
    expect(keys).toEqual(['0', '1']);
  });
});
