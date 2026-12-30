// Happy DOM 21 lacks compatMode. KaTeX checks it at import time and
// disables rendering unless the document reports standards mode.
if (!('compatMode' in document)) {
  Object.defineProperty(document, 'compatMode', { value: 'CSS1Compat' });
}
