// aasvg draws lines made of ASCII characters only. Trees and boxes usually come
// with the line characters of Unicode (U+2500 to U+257F), so these are
// translated first. What is not listed is a corner or a crossing: '+'.
const HORIZONTAL_LINES = '─━┄┅┈┉╌╍╴╶╸╺╼╾';
const VERTICAL_LINES = '│┃┆┇┊┋╎╏╵╷╹╻╽╿';
const OTHER_LINES: Record<string, string> = {
  // aasvg knows double lines.
  '═': '═',
  '║': '║',
  '╭': '.',
  '╮': '.',
  '╰': "'",
  '╯': "'",
  '╱': '/',
  '╲': '\\',
  '╳': 'X',
};

// They are two cells wide, but aasvg counts one cell for each character.
const WIDE_CHARS =
  /[\p{Emoji_Presentation}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
/** A character without width: it takes a cell, and nobody sees it. */
const FILLER = '\u200b';

// An arrow counts only at the end of a line. Anywhere else it is text.
const ARROWS = [
  { chars: '→►▶▸', ascii: '>', dx: -1, dy: 0, line: '-═+' },
  { chars: '←◄◀◂', ascii: '<', dx: 1, dy: 0, line: '-═+' },
  { chars: '↓▼▾', ascii: 'v', dx: 0, dy: -1, line: '|║+' },
  { chars: '↑▲▴', ascii: '^', dx: 0, dy: 1, line: '|║+' },
];

// aasvg draws these as slanted lines, corners and dots, also in the middle of a
// name: `b.ts` above `x/`. Next to a letter or a bracket they are text. They go
// through aasvg as characters that it does not know, and come back in the SVG.
const TEXT_MARKS = "/\\.,'`*";
const FIRST_HIDDEN_MARK = 0xe100;
const MARKS_IN_WORDS =
  /(?<=[\p{L}\p{N}\u200b_)\]}:])[/\\.,'`*]+|[/\\.,'`*]+(?=[\p{L}\p{N}_([{])/gu;

function hideTextMarks(text: string) {
  return text.replace(MARKS_IN_WORDS, marks =>
    Array.from(marks, mark =>
      String.fromCharCode(FIRST_HIDDEN_MARK + TEXT_MARKS.indexOf(mark))
    ).join('')
  );
}

function showTextMarks(svg: string) {
  return svg.replace(
    /[\ue100-\ue106]/g,
    hidden => TEXT_MARKS[hidden.charCodeAt(0) - FIRST_HIDDEN_MARK]
  );
}

function translateLine(char: string) {
  if (HORIZONTAL_LINES.includes(char)) return '-';
  if (VERTICAL_LINES.includes(char)) return '|';
  return OTHER_LINES[char] ?? '+';
}

export function toAsciiLines(code: string): string {
  const rows = code
    .replace(WIDE_CHARS, `$&${FILLER}`)
    .replace(/[\u2500-\u257f]/g, translateLine)
    .split('\n')
    .map(row => Array.from(row));

  return rows
    .map((row, y) =>
      row
        .map((char, x) => {
          const arrow = ARROWS.find(({ chars }) => chars.includes(char));
          if (!arrow) return char;
          const neighbour = rows[y + arrow.dy]?.[x + arrow.dx];
          return neighbour && arrow.line.includes(neighbour)
            ? arrow.ascii
            : char;
        })
        .join('')
    )
    .join('\n');
}

/**
 * The result is black on a transparent background. Its style sheet is not
 * scoped: show it in an `<img>`, never as a part of the page.
 */
export async function renderAsciiSvg(code: string): Promise<string> {
  const { default: aasvg } = await import('aasvg');
  // aasvg adds two helpers to every string. Keep them out of `for...in`.
  for (const helper of ['ss', 'rp']) {
    Object.defineProperty(String.prototype, helper, { enumerable: false });
  }
  const svg = aasvg(hideTextMarks(toAsciiLines(code)), { compatible: true });
  // At this size a character is as wide as its cell (8px), so columns line up.
  return showTextMarks(svg).replace(
    'font: 13px monospace',
    'font: 13.33px monospace'
  );
}
