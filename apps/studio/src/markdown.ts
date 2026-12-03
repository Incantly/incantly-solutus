/**
 * A small Markdown renderer for the agent's words in the chat (.kiro/specs/agent-dock R2.2): headings, paragraphs, lists,
 * quotes, code blocks, inline code, bold, italic and links. It builds DOM nodes from text only: no model text is ever
 * parsed as HTML, so nothing the model writes can run.
 */

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(_[^_\n]+_)|(\[[^\]\n]+\]\((?:https?:\/\/)[^)\s]+\))/;

/** Inline marks of one line of text. */
function inline(doc: Document, text: string, into: Node): void {
  let rest = text;
  while (rest !== '') {
    const m = INLINE.exec(rest);
    if (m === null) {
      into.appendChild(doc.createTextNode(rest));
      return;
    }
    if (m.index > 0) into.appendChild(doc.createTextNode(rest.slice(0, m.index)));
    const t = m[0];
    if (m[1] !== undefined) {
      const c = doc.createElement('code');
      c.textContent = t.slice(1, -1);
      into.appendChild(c);
    } else if (m[2] !== undefined || m[3] !== undefined) {
      const b = doc.createElement('strong');
      inline(doc, t.slice(2, -2), b);
      into.appendChild(b);
    } else if (m[4] !== undefined || m[5] !== undefined) {
      const i = doc.createElement('em');
      inline(doc, t.slice(1, -1), i);
      into.appendChild(i);
    } else {
      const close = t.indexOf('](');
      const a = doc.createElement('a');
      a.href = t.slice(close + 2, -1);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = t.slice(1, close);
      into.appendChild(a);
    }
    rest = rest.slice(m.index + t.length);
  }
}

/** The agent's text as a fragment of block elements. */
export function renderMarkdown(doc: Document, text: string): DocumentFragment {
  const out = doc.createDocumentFragment();
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] as string;
    if (line.trim() === '') {
      i++;
      continue;
    }
    const fence = /^\s*```(\w*)/.exec(line);
    if (fence !== null) {
      const pre = doc.createElement('pre');
      const code = doc.createElement('code');
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i] as string)) body.push(lines[i++] as string);
      i++;
      code.textContent = body.join('\n');
      pre.appendChild(code);
      out.appendChild(pre);
      continue;
    }
    const head = /^(#{1,4})\s+(.*)$/.exec(line);
    if (head !== null) {
      const h = doc.createElement(`h${Math.min(6, (head[1] as string).length + 2)}`);
      inline(doc, head[2] as string, h);
      out.appendChild(h);
      i++;
      continue;
    }
    const bullet = /^\s*[-*+]\s+/;
    const numbered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const kind = bullet.test(line) ? bullet : numbered;
      const list = doc.createElement(kind === bullet ? 'ul' : 'ol');
      while (i < lines.length && kind.test(lines[i] as string)) {
        const li = doc.createElement('li');
        inline(doc, (lines[i] as string).replace(kind, ''), li);
        list.appendChild(li);
        i++;
      }
      out.appendChild(list);
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const q = doc.createElement('blockquote');
      const body: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] as string)) body.push((lines[i++] as string).replace(/^\s*>\s?/, ''));
      inline(doc, body.join(' '), q);
      out.appendChild(q);
      continue;
    }
    const p = doc.createElement('p');
    const body: string[] = [];
    while (i < lines.length && (lines[i] as string).trim() !== '' && !/^\s*(```|#{1,4}\s|[-*+]\s|\d+[.)]\s|>)/.test(lines[i] as string)) body.push((lines[i++] as string).trim());
    // a line no rule above took is a paragraph of its own, so the loop always moves on
    if (body.length === 0) body.push((lines[i++] as string).trim());
    body.forEach((b, k) => {
      if (k > 0) p.appendChild(doc.createElement('br'));
      inline(doc, b, p);
    });
    out.appendChild(p);
  }
  return out;
}
