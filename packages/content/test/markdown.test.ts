import { describe, expect, it } from 'vitest';
import {
  ArticleFormatError,
  countWords,
  isSafeUrl,
  parseInline,
  parseMarkdown,
  readingMinutes,
} from '../src/markdown';

describe('parseMarkdown', () => {
  it('parses headings, paragraphs, pull quotes, lists, images and rules', () => {
    const blocks = parseMarkdown(`Intro *with* **marks** and a [link](https://example.org).

## A section

> Quoted text that
> spans lines.
> — Someone

- one
- two

1. first
2. second

![Alt text](/images/x.svg "A caption")

---

### Sub`);
    expect(blocks.map((b) => b.type)).toEqual([
      'paragraph',
      'heading',
      'pullquote',
      'list',
      'list',
      'image',
      'rule',
      'heading',
    ]);
    expect(blocks[1]).toEqual({ type: 'heading', level: 2, text: 'A section', id: 'a-section' });
    expect(blocks[2]).toMatchObject({ type: 'pullquote', attribution: 'Someone' });
    expect(blocks[3]).toMatchObject({ ordered: false });
    expect(blocks[4]).toMatchObject({ ordered: true });
    expect(blocks[5]).toEqual({
      type: 'image',
      src: '/images/x.svg',
      alt: 'Alt text',
      caption: 'A caption',
    });
  });

  it('never produces HTML: tags are kept as literal text', () => {
    const blocks = parseMarkdown('Hello <script>alert(1)</script> <img src=x onerror=alert(1)>');
    expect(blocks).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Hello <script>alert(1)</script> <img src=x onerror=alert(1)>' },
        ],
      },
    ]);
  });

  it('drops unsafe link targets but keeps the text', () => {
    expect(parseInline('[click](javascript:alert(1))')).toEqual([{ type: 'text', text: 'click' }]);
    expect(parseInline('[x](//evil.example)')).toEqual([{ type: 'text', text: 'x' }]);
    expect(isSafeUrl('data:text/html,hi')).toBe(false);
    expect(isSafeUrl('https://plato.stanford.edu/entries/rawls/')).toBe(true);
  });

  it('rejects unsafe images and images without alt text', () => {
    expect(() => parseMarkdown('![x](javascript:alert(1))')).toThrow(ArticleFormatError);
    expect(() => parseMarkdown('![](/a.svg)')).toThrow(/alt text/);
  });

  it('rejects top-level "# " headings (the title lives in frontmatter)', () => {
    expect(() => parseMarkdown('# Title')).toThrow(ArticleFormatError);
  });

  it('creates unique heading ids', () => {
    const b = parseMarkdown('## Same\n\n## Same');
    expect(b.map((x) => (x.type === 'heading' ? x.id : ''))).toEqual(['same', 'same-2']);
  });

  it('does not treat intra-word underscores or lone asterisks as emphasis', () => {
    expect(parseInline('snake_case_name and 5 * 3')).toEqual([
      { type: 'text', text: 'snake_case_name and 5 * 3' },
    ]);
  });

  it('counts words and estimates reading time', () => {
    const b = parseMarkdown(`${'word '.repeat(440)}\n\n> pull quote is not counted`);
    expect(countWords(b)).toBe(440);
    expect(readingMinutes(440)).toBe(3);
    expect(readingMinutes(400)).toBe(2);
    expect(readingMinutes(50)).toBe(1);
  });
});
