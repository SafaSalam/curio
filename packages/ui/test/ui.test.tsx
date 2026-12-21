import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);
import { ArticleBody, ArticleView, ConstellationMap, LessonCard } from '../src/index';
import { buildCatalog } from '../../content/scripts/build';
import { buildConstellation, parseMarkdown, summarize } from '@curio/content';

const catalog = buildCatalog();
const article = catalog.articles.find((a) => a.slug === 'the-library-that-refused-to-burn')!;

describe('ArticleBody', () => {
  it('renders markup-looking text as text, never as HTML', () => {
    const { container } = render(
      <ArticleBody blocks={parseMarkdown('Hi <img src=x onerror=alert(1)> **bold**')} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
  it('opens external links safely', () => {
    const { container } = render(
      <ArticleBody blocks={parseMarkdown('[SEP](https://plato.stanford.edu/)')} />,
    );
    const a = container.querySelector('a')!;
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
  });
});

describe('ArticleView', () => {
  const noop = () => {};
  it('shows editorial metadata, sources and reflection', () => {
    render(
      <ArticleView
        article={article}
        domainName="History"
        heroSrc="/x.svg"
        saved={false}
        completed={false}
        onToggleSave={noop}
        onComplete={noop}
        onShare={noop}
      />,
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'The Library That Refused to Burn',
    );
    expect(screen.getByText(/min read/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Sources/ })).toBeTruthy();
    expect(screen.getByText(article.reflectionQuestion!)).toBeTruthy();
  });
  it('wires save, share and complete actions with accessible labels', () => {
    const onSave = vi.fn();
    const onComplete = vi.fn();
    const onShare = vi.fn();
    render(
      <ArticleView
        article={article}
        domainName="History"
        heroSrc="/x.svg"
        saved={false}
        completed={false}
        onToggleSave={onSave}
        onComplete={onComplete}
        onShare={onShare}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save to library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Share this lesson' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark lesson as complete' }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onShare).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledOnce();
  });
  it('offers to resume an unfinished lesson', () => {
    render(
      <ArticleView
        article={article}
        domainName="History"
        heroSrc="/x.svg"
        saved
        completed={false}
        initialProgress={42}
        onToggleSave={noop}
        onComplete={noop}
        onShare={noop}
      />,
    );
    expect(screen.getByText(/42% of the way/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Remove from library' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });
});

describe('LessonCard', () => {
  it('hides title and topic while sealed', () => {
    render(
      <LessonCard
        article={summarize(article)}
        domainName="History"
        slot="evening"
        heroSrc="/x.svg"
        status="scheduled"
        sealedUntil="7:00 PM"
        href="/read/x"
      />,
    );
    expect(screen.queryByText(article.title)).toBeNull();
    expect(screen.getByText('7:00 PM')).toBeTruthy();
  });
  it('shows the lesson once delivered', () => {
    render(
      <LessonCard
        article={summarize(article)}
        domainName="History"
        slot="morning"
        heroSrc="/x.svg"
        status="delivered"
        href="/read/x"
      />,
    );
    expect(screen.getByText(article.title)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Begin reading/ }).getAttribute('href')).toBe(
      '/read/x',
    );
  });
});

describe('ConstellationMap', () => {
  it('renders one keyboard-focusable star per node', () => {
    const model = buildConstellation(catalog, [article.id]);
    const onSelect = vi.fn();
    render(<ConstellationMap model={model} onSelect={onSelect} />);
    const stars = screen.getAllByRole('button');
    expect(stars).toHaveLength(model.nodes.length);
    fireEvent.keyDown(stars[0]!, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalled();
  });
});
