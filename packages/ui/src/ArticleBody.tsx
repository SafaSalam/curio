import type { Block, Inline } from '@curio/types';
import { isSafeUrl } from '@curio/content';
import type { ReactNode } from 'react';

/**
 * Renders a structured article body. Built only from React elements —
 * there is no dangerouslySetInnerHTML anywhere, so content cannot inject markup.
 */
export function InlineNodes({ nodes }: { nodes: Inline[] }): ReactNode {
  return nodes.map((n, i) => {
    switch (n.type) {
      case 'text':
        return n.text;
      case 'em':
        return (
          <em key={i}>
            <InlineNodes nodes={n.children} />
          </em>
        );
      case 'strong':
        return (
          <strong key={i}>
            <InlineNodes nodes={n.children} />
          </strong>
        );
      case 'link': {
        // Defence in depth: the parser already filters URLs.
        if (!isSafeUrl(n.href)) return <InlineNodes key={i} nodes={n.children} />;
        const external = /^https?:/.test(n.href);
        return (
          <a
            key={i}
            href={n.href}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            <InlineNodes nodes={n.children} />
          </a>
        );
      }
    }
  });
}

export function ArticleBody({
  blocks,
  resolveImage = (s) => s,
}: {
  blocks: Block[];
  resolveImage?: (src: string) => string;
}) {
  return (
    <div className="c-prose">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading':
            return b.level === 2 ? (
              <h2 key={i} id={b.id}>
                {b.text}
              </h2>
            ) : (
              <h3 key={i} id={b.id}>
                {b.text}
              </h3>
            );
          case 'paragraph':
            return (
              <p key={i}>
                <InlineNodes nodes={b.children} />
              </p>
            );
          case 'pullquote':
            return (
              <blockquote key={i} className="c-pullquote">
                <p>
                  <InlineNodes nodes={b.children} />
                </p>
                {b.attribution ? <footer>— {b.attribution}</footer> : null}
              </blockquote>
            );
          case 'list': {
            const Tag = b.ordered ? 'ol' : 'ul';
            return (
              <Tag key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>
                    <InlineNodes nodes={item} />
                  </li>
                ))}
              </Tag>
            );
          }
          case 'image':
            return isSafeUrl(b.src) ? (
              <figure key={i} className="c-figure">
                <img className="c-hero" src={resolveImage(b.src)} alt={b.alt} loading="lazy" />
                {b.caption ? <figcaption className="c-figcaption">{b.caption}</figcaption> : null}
              </figure>
            ) : null;
          case 'rule':
            return <hr key={i} className="c-rule" />;
        }
      })}
    </div>
  );
}
