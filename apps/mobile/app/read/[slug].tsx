import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArticleBody } from '../../src/components/ArticleBody';
import {
  Button,
  Empty,
  Hero,
  Kicker,
  Loading,
  Sans,
  Serif,
  useAppTheme,
} from '../../src/components/ui';
import { index, siteUrl, useCurio, useStoreState } from '../../src/curio';
import { fonts } from '../../src/theme';

export default function ReaderScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const article = typeof slug === 'string' ? index.bySlug.get(slug) : undefined;
  const { store } = useCurio();
  const state = useStoreState(store);
  const t = useAppTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [percent, setPercent] = useState(0);
  const [reflection, setReflection] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const last = useRef({ at: Date.now(), saved: 0 });
  const resumed = useRef(false);

  const assignmentKey = useMemo(() => {
    if (!state || !article) return null;
    return (
      Object.entries(state.assignments).find(([, a]) => a.articleId === article.id)?.[0] ?? null
    );
  }, [state, article]);

  useEffect(() => {
    if (store && assignmentKey) void store.setReadingStatus(assignmentKey, 'opened');
  }, [store, assignmentKey]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  if (!store || !state) return <Loading />;
  if (!article) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background, padding: 20 }}>
        <Empty title="Lesson not found">
          This lesson isn’t in this version of Curio’s library.
        </Empty>
        <Button label="Back to today" onPress={() => router.replace('/')} />
      </SafeAreaView>
    );
  }

  const progress = state.progress[article.id];
  const saved = Boolean(state.saved[article.id]);
  const completed = Boolean(progress?.completedAt);
  const reflections = state.reflections.filter((r) => r.articleId === article.id);

  // Progress: furthest point reached, saved at most every few seconds.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const max = Math.max(1, contentSize.height - layoutMeasurement.height);
    const p = Math.min(100, Math.max(0, Math.round((contentOffset.y / max) * 100)));
    if (p > percent) setPercent(p);
    const now = Date.now();
    if (p > last.current.saved && now - last.current.at > 3000) {
      void store.recordProgress(article.id, p, Math.round((now - last.current.at) / 1000));
      last.current = { at: now, saved: p };
    }
  };

  const share = async () => {
    const url = siteUrl ? `${siteUrl}/read/${article.slug}` : undefined;
    await Share.share({
      title: article.title,
      message: url ? `${article.title}: ${url}` : `${article.title}: ${article.teaser}`,
      ...(url ? { url } : {}),
    }).catch(() => {});
  };

  const shown = Math.max(percent, progress?.progress ?? 0);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: t.background }}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 12,
          height: 48,
        }}
      >
        <Button
          small
          variant="ghost"
          label="‹ Back"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <Sans muted style={{ fontSize: 12 }}>
          {assignmentKey
            ? assignmentKey.endsWith('morning')
              ? 'Morning reading'
              : 'Evening reading'
            : ''}
        </Sans>
        <View style={{ width: 64 }} />
      </View>
      <View style={{ height: 2, backgroundColor: t.rule }}>
        <View style={{ height: 2, width: `${shown}%`, backgroundColor: t.accent }} />
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scroller}
          onScroll={onScroll}
          scrollEventThrottle={64}
          contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
          onContentSizeChange={(_, h) => {
            // Resume where the reader left off.
            if (resumed.current || !progress?.progress || completed) return;
            resumed.current = true;
            scroller.current?.scrollTo({
              y: (progress.progress / 100) * Math.max(0, h - 600),
              animated: false,
            });
          }}
        >
          <Kicker>
            {index.domainName(article.domain)} · {article.subtopic}
          </Kicker>
          <Serif
            accessibilityRole="header"
            style={{
              fontFamily: fonts.serifMedium,
              fontSize: 34,
              lineHeight: 39,
              marginTop: 10,
              letterSpacing: -0.5,
            }}
          >
            {article.title}
          </Serif>
          <Serif
            style={{
              fontFamily: fonts.serifItalic,
              fontSize: 19,
              lineHeight: 27,
              color: t.textMuted,
              marginTop: 10,
            }}
          >
            {article.subtitle}
          </Serif>
          <Sans muted style={{ fontSize: 13, marginTop: 12 }}>
            {article.author} ·{' '}
            {new Date(article.publishedAt).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}{' '}
            · {article.estimatedReadMinutes} min read · {article.wordCount} words
          </Sans>
          <View style={{ marginVertical: 22 }}>
            <Hero
              slug={article.slug}
              domain={article.domain}
              height={210}
              label={article.heroImageAlt}
            />
            {article.heroImageCredit ? (
              <Sans muted style={{ fontSize: 12, marginTop: 6 }}>
                {article.heroImageCredit}
              </Sans>
            ) : null}
          </View>
          <ArticleBody blocks={article.body.blocks} />

          {article.reflectionQuestion ? (
            <View
              style={{
                marginTop: 32,
                padding: 18,
                borderRadius: 8,
                backgroundColor: t.successSoft,
              }}
            >
              <Kicker color={t.success}>Reflect</Kicker>
              <Serif
                style={{
                  fontFamily: fonts.serifMedium,
                  fontSize: 20,
                  lineHeight: 27,
                  marginTop: 6,
                }}
              >
                {article.reflectionQuestion}
              </Serif>
              {reflections.map((r) => (
                <Serif
                  key={r.id}
                  style={{ fontSize: 16, lineHeight: 24, marginTop: 10, color: t.textMuted }}
                >
                  “{r.response}”
                </Serif>
              ))}
              <TextInput
                value={reflection}
                onChangeText={setReflection}
                placeholder="A sentence or two, just for you"
                placeholderTextColor={t.textSubtle}
                multiline
                maxLength={2000}
                accessibilityLabel="Your reflection"
                style={{
                  marginTop: 12,
                  minHeight: 80,
                  padding: 12,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: t.rule,
                  backgroundColor: t.surface,
                  color: t.text,
                  fontFamily: fonts.serif,
                  fontSize: 16,
                  textAlignVertical: 'top',
                }}
              />
              <View style={{ marginTop: 10, alignItems: 'flex-start' }}>
                <Button
                  small
                  variant="secondary"
                  label="Save reflection"
                  disabled={!reflection.trim()}
                  onPress={async () => {
                    await store.addReflection(article.id, reflection.trim());
                    setReflection('');
                    setToast('Reflection saved');
                  }}
                />
              </View>
            </View>
          ) : null}

          <View style={{ marginTop: 32 }}>
            <Serif
              accessibilityRole="header"
              style={{ fontFamily: fonts.serifMedium, fontSize: 20 }}
            >
              Sources
            </Serif>
            {article.sources.map((s, i) => (
              <Pressable
                key={i}
                accessibilityRole="link"
                accessibilityLabel={`Source: ${s.title}${s.publisher ? `, ${s.publisher}` : ''}`}
                disabled={!s.url}
                onPress={() => s.url && /^https:\/\//.test(s.url) && void Linking.openURL(s.url)}
                style={{ paddingVertical: 8 }}
              >
                <Sans style={{ color: t.link, textDecorationLine: 'underline' }}>{s.title}</Sans>
                {s.publisher ? (
                  <Sans muted style={{ fontSize: 13 }}>
                    {s.publisher}
                  </Sans>
                ) : null}
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {toast ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            position: 'absolute',
            bottom: 96,
            alignSelf: 'center',
            backgroundColor: t.text,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 20,
          }}
        >
          <Sans style={{ color: t.background, fontSize: 14 }}>{toast}</Sans>
        </View>
      ) : null}

      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 24,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: 8,
          paddingLeft: 16,
          borderRadius: 12,
          backgroundColor: t.surface,
          borderWidth: 1,
          borderColor: t.rule,
        }}
      >
        <Sans muted style={{ flex: 1, fontSize: 13 }} accessibilityRole="text">
          {completed ? 'Completed' : `${shown}% read`}
        </Sans>
        <Button
          small
          variant="ghost"
          label={saved ? '★' : '☆'}
          accessibilityLabel={saved ? 'Remove from library' : 'Save to library'}
          onPress={() =>
            void store
              .setSaved(article.id, !saved)
              .then(() => setToast(saved ? 'Removed from your library' : 'Saved to your library'))
          }
        />
        <Button small variant="ghost" label="Share" onPress={share} />
        <Button
          small
          label={completed ? 'Done ✓' : 'Mark complete'}
          disabled={completed}
          accessibilityLabel={completed ? 'Lesson completed' : 'Mark lesson as complete'}
          onPress={() => void store.complete(article.id).then(() => setToast('Lesson complete'))}
        />
      </View>
    </SafeAreaView>
  );
}
