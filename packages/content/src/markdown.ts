import type { Block, Inline } from '@curio/types';

/**
 * A deliberately small Markdown dialect for Curio articles.
 *
 * Output is a structured block tree (never HTML), so every renderer — React
 * DOM, React Native — builds elements from data and nothing in an article can
 * inject markup or script. Unsupported syntax is rendered as literal text.
 *
 * Supported:
 *   ## Heading / ### Subheading
 *   paragraphs, *em*, **strong**, [link](https://…)
 *   > Pull quote text
 *   > — Attribution            (optional last line starting with — or --)
 *   ![Alt text](/images/x.svg "Caption")
 *   - unordered / 1. ordered lists
 *   ---  (section rule)
 */

export class ArticleFormatError extends Error {}

const SAFE_URL = /^(https?:\/\/[^\s<>"']+|\/[A-Za-z0-9/_.-]*)$/;

export function isSafeUrl(url: string): boolean {
  return SAFE_URL.test(url) && !/^\/\//.test(url);
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ type: 'text', text: buf });
    buf = '';
  };
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    // **strong**
    let m = /^\*\*(.+?)\*\*/.exec(rest);
    if (m) {
      flush();
      out.push({ type: 'strong', children: parseInline(m[1]!) });
      i += m[0].length;
      continue;
    }
    // *em* or _em_
    m = /^\*([^*\s][^*]*?)\*/.exec(rest) ?? /^_([^_\s][^_]*?)_(?![A-Za-z0-9])/.exec(rest);
    if (m && (i === 0 || !/[A-Za-z0-9]/.test(src[i - 1]!) || rest[0] === '*')) {
      flush();
      out.push({ type: 'em', children: parseInline(m[1]!) });
      i += m[0].length;
      continue;
    }
    // [text](url)
    m = /^\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/.exec(rest);
    if (m) {
      flush();
      const href = m[2]!;
      if (isSafeUrl(href)) out.push({ type: 'link', href, children: parseInline(m[1]!) });
      else out.push({ type: 'text', text: m[1]! });
      i += m[0].length;
      continue;
    }
    buf += src[i];
    i++;
  }
  flush();
  return mergeText(out);
}

function mergeText(nodes: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (n.type === 'text' && prev?.type === 'text') prev.text += n.text;
    else out.push(n);
  }
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  const usedIds = new Set<string>();
  let i = 0;

  const uniqueId = (text: string) => {
    const base = slugifyHeading(text) || 'section';
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);
    return id;
  };

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    let m = /^(#{2,3})\s+(.+)$/.exec(trimmed);
    if (m) {
      const text = m[2]!.trim();
      blocks.push({ type: 'heading', level: m[1]!.length as 2 | 3, text, id: uniqueId(text) });
      i++;
      continue;
    }
    if (/^#\s/.test(trimmed))
      throw new ArticleFormatError(`Line ${i + 1}: use the title field, not "# " headings`);

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'rule' });
      i++;
      continue;
    }

    m = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/.exec(trimmed);
    if (m) {
      const [, alt, src, caption] = m;
      if (!isSafeUrl(src!))
        throw new ArticleFormatError(`Line ${i + 1}: unsafe image URL "${src}"`);
      if (!alt) throw new ArticleFormatError(`Line ${i + 1}: images need alt text`);
      blocks.push({ type: 'image', src: src!, alt: alt!, caption: caption ?? null });
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        quote.push(lines[i]!.trim().replace(/^>\s?/, ''));
        i++;
      }
      let attribution: string | null = null;
      const last = quote[quote.length - 1] ?? '';
      if (/^(—|--)\s*/.test(last) && quote.length > 1) {
        attribution = last.replace(/^(—|--)\s*/, '').trim();
        quote.pop();
      }
      blocks.push({
        type: 'pullquote',
        children: parseInline(quote.join(' ').trim()),
        attribution,
      });
      continue;
    }

    const listMatch = /^(-|\*|\d+\.)\s+/.exec(trimmed);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]!);
      const items: Inline[][] = [];
      while (i < lines.length) {
        const l = lines[i]!.trim();
        const lm = /^(-|\*|\d+\.)\s+(.*)$/.exec(l);
        if (lm && /\d/.test(lm[1]!) === ordered) {
          items.push(parseInline(lm[2]!));
          i++;
        } else if (l && !lm && items.length && /^\s{2,}/.test(lines[i]!)) {
          // continuation line of the previous item
          items[items.length - 1]!.push({ type: 'text', text: ` ${l}` });
          i++;
        } else break;
      }
      blocks.push({ type: 'list', ordered, items: items.map(mergeText) });
      continue;
    }

    // paragraph: gather until blank line or another block start
    const para: string[] = [];
    while (i < lines.length) {
      const l = lines[i]!.trim();
      if (!l || /^(#{1,3}\s|>|!\[|(-|\*|\d+\.)\s|-{3,}$)/.test(l)) break;
      para.push(l);
      i++;
    }
    blocks.push({ type: 'paragraph', children: parseInline(para.join(' ')) });
  }
  return blocks;
}

export function inlineText(nodes: Inline[]): string {
  return nodes.map((n) => (n.type === 'text' ? n.text : inlineText(n.children))).join('');
}

export function blockText(b: Block): string {
  switch (b.type) {
    case 'heading':
      return b.text;
    case 'paragraph':
    case 'pullquote':
      return inlineText(b.children);
    case 'list':
      return b.items.map(inlineText).join(' ');
    case 'image':
      return b.caption ?? '';
    case 'rule':
      return '';
  }
}

/** Words of prose (headings, paragraphs, lists — pull quotes repeat the text so are excluded). */
export function countWords(blocks: Block[]): number {
  return blocks
    .filter((b) => b.type !== 'pullquote' && b.type !== 'image')
    .map(blockText)
    .join(' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/**
 * Reading time for learning-paced reading. Average silent reading of
 * non-fiction is ~238 wpm (Brysbaert, 2019); Curio lessons are read for
 * understanding, so we use 200 wpm and round up.
 */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / 200));
}
