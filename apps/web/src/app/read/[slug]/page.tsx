import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { index } from '@/lib/catalog';
import { Reader } from '@/components/Reader';

export function generateStaticParams() {
  return index.approved.map((a) => ({ slug: a.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = index.bySlug.get(slug);
  if (!a) return {};
  return {
    title: a.title,
    description: a.teaser,
    openGraph: {
      title: a.title,
      description: a.subtitle,
      type: 'article',
      images: [`/heroes/${a.slug}.svg`],
    },
  };
}

export default async function ReadPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = index.bySlug.get(slug);
  if (!article || article.editorialStatus !== 'approved') notFound();
  return <Reader slug={slug} />;
}
