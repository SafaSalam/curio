import { nextDelivery } from '@curio/scheduling';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import {
  Button,
  Empty,
  Hero,
  Kicker,
  Loading,
  Sans,
  Screen,
  Serif,
  Title,
  useAppTheme,
} from '../../src/components/ui';
import { index, useCurio, useNow, useStoreState } from '../../src/curio';
import { formatDate, formatLocalDate, formatTime, relativeUntil } from '../../src/format';
import { fonts } from '../../src/theme';

export default function TodayScreen() {
  const { store, notificationsOn, permission } = useCurio();
  const state = useStoreState(store);
  const now = useNow();
  const t = useAppTheme();
  if (!store || !state) return <Loading label="Preparing today's lessons" />;

  const tz = state.prefs.timezone;
  const today = store.today(now);
  const next = nextDelivery(now, state.prefs);
  const archive = store
    .history(now)
    .filter((h) => h.localDate < today.localDate)
    .slice(0, 5);
  const greeting =
    now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';

  const card = (slot: 'morning' | 'evening') => {
    const a = today[slot];
    if (!a)
      return <Empty title="No lesson yet">Lessons appear once the library is available.</Empty>;
    const due = new Date(a.scheduledFor);
    const sealed = due > now && a.status === 'scheduled' && !store.isDelivered(a.key);
    const progress = store.progressOf(a.articleId);
    const open = async () => {
      if (sealed) await store.markDelivery(a.key, 'opened', 'opened early on mobile');
      router.push(`/read/${a.article.slug}`);
    };
    return (
      <View
        style={{
          backgroundColor: t.surface,
          borderColor: t.rule,
          borderWidth: 1,
          borderRadius: 10,
          overflow: 'hidden',
          marginBottom: 18,
        }}
      >
        <View>
          <Hero
            slug={a.article.slug}
            domain={a.article.domain}
            height={170}
            radius={0}
            label={sealed ? undefined : a.article.heroImageAlt}
          />
          {sealed ? (
            <View
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: t.dark ? 'rgba(18,16,13,0.82)' : 'rgba(27,24,21,0.78)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Kicker color="#F6E7C1">Sealed until</Kicker>
              <Serif style={{ color: '#FFFBF5', fontSize: 28, lineHeight: 34, marginTop: 4 }}>
                {formatTime(due, tz)}
              </Serif>
            </View>
          ) : null}
        </View>
        <View style={{ padding: 18 }}>
          <Kicker>
            {slot === 'morning' ? '☼  Morning reading' : '☾  Evening reading'}
            {sealed ? '' : `  ·  ${index.domainName(a.article.domain)}`}
          </Kicker>
          <Serif
            style={{ fontFamily: fonts.serifMedium, fontSize: 26, lineHeight: 31, marginTop: 8 }}
          >
            {sealed ? 'A surprise is on its way' : a.article.title}
          </Serif>
          <Serif style={{ fontSize: 16, lineHeight: 24, color: t.textMuted, marginTop: 6 }}>
            {sealed
              ? 'Unlocks at its delivery time. No previews; that’s half the fun.'
              : a.article.teaser}
          </Serif>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 16,
            }}
          >
            <Sans muted style={{ fontSize: 13 }}>
              {a.article.estimatedReadMinutes} min
              {progress?.completedAt
                ? '  ·  ✓ Read'
                : progress?.progress
                  ? `  ·  ${progress.progress}% read`
                  : ''}
            </Sans>
            {sealed ? (
              <Button
                small
                variant="ghost"
                label="Open early"
                accessibilityLabel={`Open the ${slot} lesson early`}
                onPress={open}
              />
            ) : (
              <Button
                small
                label={
                  progress?.completedAt
                    ? 'Read again'
                    : progress?.progress
                      ? 'Continue'
                      : 'Begin reading'
                }
                accessibilityLabel={`Read: ${a.article.title}`}
                onPress={open}
              />
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <Screen>
      {!state.prefs.onboarded ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/welcome')}
          style={{ backgroundColor: t.accentSoft, padding: 14, borderRadius: 8, marginBottom: 20 }}
        >
          <Sans style={{ fontFamily: fonts.sansSemibold }}>Welcome to Curio</Sans>
          <Sans muted style={{ fontSize: 14 }}>
            Choose when your two daily lessons arrive →
          </Sans>
        </Pressable>
      ) : !notificationsOn || permission !== 'granted' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings')}
          style={{
            borderColor: t.rule,
            borderWidth: 1,
            padding: 14,
            borderRadius: 8,
            marginBottom: 20,
          }}
        >
          <Sans style={{ fontSize: 14 }}>
            Lesson notifications are off. Your lessons still wait here. Turn them on in Settings →
          </Sans>
        </Pressable>
      ) : null}
      <Kicker color={t.textSubtle}>
        {greeting}
        {state.prefs.displayName ? `, ${state.prefs.displayName}` : ''}
      </Kicker>
      <Title style={{ marginTop: 6 }}>Today’s Lessons</Title>
      <Sans muted style={{ fontSize: 13, marginTop: 6, marginBottom: 20 }}>
        {formatDate(now, tz)} · Next: {next.slot} at {formatTime(next.at, tz)} (
        {relativeUntil(next.at, now)})
      </Sans>
      {card('morning')}
      {card('evening')}
      <Serif
        accessibilityRole="header"
        style={{
          fontFamily: fonts.serifMedium,
          fontSize: 22,
          marginTop: 14,
          paddingBottom: 8,
          borderBottomWidth: 1,
          borderBottomColor: t.rule,
        }}
      >
        From your archive
      </Serif>
      {archive.length === 0 ? (
        <Sans muted style={{ paddingVertical: 14 }}>
          Earlier lessons are kept here, including ones you miss. Nothing piles up.
        </Sans>
      ) : (
        archive.map((h) => (
          <Pressable
            key={h.key}
            accessibilityRole="button"
            accessibilityLabel={`${h.article.title}, ${h.status}`}
            onPress={() => router.push(`/read/${h.article.slug}`)}
            style={{
              flexDirection: 'row',
              gap: 12,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: t.rule,
            }}
          >
            <View style={{ width: 64 }}>
              <Hero slug={h.article.slug} domain={h.article.domain} height={48} radius={4} />
            </View>
            <View style={{ flex: 1 }}>
              <Sans muted style={{ fontSize: 12 }}>
                {formatLocalDate(h.localDate)} · {h.slot}{' '}
                {h.status === 'completed' ? '· ✓ Read' : h.status === 'missed' ? '· Missed' : ''}
              </Sans>
              <Serif
                style={{ fontFamily: fonts.serifMedium, fontSize: 17, lineHeight: 22 }}
                numberOfLines={2}
              >
                {h.article.title}
              </Serif>
            </View>
          </Pressable>
        ))
      )}
    </Screen>
  );
}
