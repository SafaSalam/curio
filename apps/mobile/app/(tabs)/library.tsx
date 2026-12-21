import type { Article } from '@curio/types';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import {
  Chip,
  Empty,
  Hero,
  Loading,
  Sans,
  Screen,
  Serif,
  Title,
  useAppTheme,
} from '../../src/components/ui';
import { index, useCurio, useStoreState } from '../../src/curio';
import { formatLocalDate } from '../../src/format';
import { fonts } from '../../src/theme';

type Tab = 'saved' | 'completed' | 'history';
type Row = { key: string; article: Article; caption: string };

export default function LibraryScreen() {
  const { store } = useCurio();
  const state = useStoreState(store);
  const t = useAppTheme();
  const [tab, setTab] = useState<Tab>('saved');
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => {
    if (!store || !state) return [];
    const all: (Omit<Row, 'article'> & { article: Article | undefined })[] =
      tab === 'saved'
        ? Object.entries(state.saved)
            .sort(([, a], [, b]) => (a.savedAt < b.savedAt ? 1 : -1))
            .map(([id, s]) => ({
              key: id,
              article: index.byId.get(id),
              caption: `Saved ${new Date(s.savedAt).toLocaleDateString()}`,
            }))
        : tab === 'completed'
          ? store.completedIds().map((id) => ({
              key: id,
              article: index.byId.get(id),
              caption: `Read ${new Date(state.progress[id]?.completedAt ?? Date.now()).toLocaleDateString()}`,
            }))
          : store.history().map((h) => ({
              key: h.key,
              article: h.article,
              caption: `${formatLocalDate(h.localDate)} · ${h.slot} · ${h.status === 'completed' ? 'Read' : h.status === 'missed' ? 'Missed' : h.status === 'opened' ? 'Started' : 'Unread'}`,
            }));
    const q = query.trim().toLowerCase();
    return all
      .filter((r): r is Row => Boolean(r.article))
      .filter((r) => !domain || r.article.domain === domain)
      .filter(
        (r) =>
          !q ||
          [
            r.article.title,
            r.article.subtitle,
            r.article.teaser,
            r.article.subtopic,
            index.domainName(r.article.domain),
          ].some((s) => s.toLowerCase().includes(q)),
      );
  }, [store, state, tab, query, domain]);

  if (!store || !state) return <Loading />;
  const domains = index.domains.filter(
    (d) => rows.some((r) => r.article.domain === d.slug) || d.slug === domain,
  );

  return (
    <Screen>
      <Title>My Library</Title>
      <Serif style={{ fontFamily: fonts.serifItalic, color: t.textMuted, marginTop: 6 }}>
        Saved, finished and delivered. Searchable, never a feed.
      </Serif>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }} accessibilityRole="tablist">
        {(
          [
            ['saved', 'Saved'],
            ['completed', 'Completed'],
            ['history', 'History'],
          ] as const
        ).map(([id, label]) => (
          <Chip key={id} label={label} selected={tab === id} onPress={() => setTab(id)} />
        ))}
      </View>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search titles, topics, ideas…"
        placeholderTextColor={t.textSubtle}
        accessibilityLabel="Search your library"
        style={{
          marginTop: 14,
          borderWidth: 1,
          borderColor: t.rule,
          backgroundColor: t.surface,
          color: t.text,
          borderRadius: 6,
          paddingHorizontal: 12,
          minHeight: 44,
          fontFamily: fonts.sans,
          fontSize: 15,
        }}
      />
      {domains.length > 1 || domain ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 10 }}
          contentContainerStyle={{ gap: 8 }}
        >
          <Chip label="All" selected={!domain} onPress={() => setDomain(null)} />
          {domains.map((d) => (
            <Chip
              key={d.slug}
              label={d.name}
              selected={domain === d.slug}
              onPress={() => setDomain(domain === d.slug ? null : d.slug)}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={{ marginTop: 8 }}>
        {rows.length === 0 ? (
          <Empty
            title={
              query || domain
                ? 'Nothing matches'
                : tab === 'saved'
                  ? 'Nothing saved yet'
                  : tab === 'completed'
                    ? 'No finished lessons yet'
                    : 'No history yet'
            }
          >
            {query || domain
              ? 'Try a different word or clear the filter.'
              : tab === 'saved'
                ? 'Tap ☆ on any lesson to keep it here.'
                : 'Your lessons collect here as you read them.'}
          </Empty>
        ) : (
          rows.map((r) => (
            <Pressable
              key={r.key}
              accessibilityRole="button"
              accessibilityLabel={`${r.article.title}. ${r.caption}`}
              onPress={() => router.push(`/read/${r.article.slug}`)}
              style={{
                flexDirection: 'row',
                gap: 12,
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: t.rule,
              }}
            >
              <View style={{ width: 72 }}>
                <Hero slug={r.article.slug} domain={r.article.domain} height={54} radius={4} />
              </View>
              <View style={{ flex: 1 }}>
                <Sans
                  style={{
                    fontSize: 11,
                    color: t.accent,
                    fontFamily: fonts.sansSemibold,
                    letterSpacing: 1,
                    textTransform: 'uppercase',
                  }}
                >
                  {index.domainName(r.article.domain)}
                </Sans>
                <Serif
                  style={{ fontFamily: fonts.serifMedium, fontSize: 17, lineHeight: 22 }}
                  numberOfLines={2}
                >
                  {r.article.title}
                </Serif>
                <Sans muted style={{ fontSize: 12 }}>
                  {r.caption}
                </Sans>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </Screen>
  );
}
