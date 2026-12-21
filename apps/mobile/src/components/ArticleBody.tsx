import { isSafeUrl } from '@curio/content';
import type { Block, Inline } from '@curio/types';
import { Linking, Text, View } from 'react-native';
import { fonts } from '../theme';
import { Serif, useAppTheme } from './ui';

/**
 * Native renderer for the structured article body. Content is never parsed
 * as markup on device: only the vetted block tree is drawn, and links open
 * in the system browser after a safety check.
 */
function InlineText({ nodes }: { nodes: Inline[] }) {
  const t = useAppTheme();
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.type) {
          case 'text':
            return n.text;
          case 'em':
            return (
              <Text key={i} style={{ fontFamily: fonts.serifItalic }}>
                <InlineText nodes={n.children} />
              </Text>
            );
          case 'strong':
            return (
              <Text key={i} style={{ fontFamily: fonts.serifSemibold }}>
                <InlineText nodes={n.children} />
              </Text>
            );
          case 'link': {
            if (!isSafeUrl(n.href) || !/^https?:/.test(n.href))
              return <InlineText key={i} nodes={n.children} />;
            return (
              <Text
                key={i}
                accessibilityRole="link"
                style={{ color: t.link, textDecorationLine: 'underline' }}
                onPress={() => void Linking.openURL(n.href)}
              >
                <InlineText nodes={n.children} />
              </Text>
            );
          }
        }
      })}
    </>
  );
}

const body = { fontSize: 19, lineHeight: 31 };

export function ArticleBody({ blocks }: { blocks: Block[] }) {
  const t = useAppTheme();
  return (
    <View style={{ gap: 18 }}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading':
            return (
              <Serif
                key={i}
                accessibilityRole="header"
                style={{
                  fontFamily: fonts.serifSemibold,
                  fontSize: b.level === 2 ? 25 : 21,
                  lineHeight: b.level === 2 ? 31 : 27,
                  marginTop: 12,
                }}
              >
                {b.text}
              </Serif>
            );
          case 'paragraph':
            return (
              <Serif key={i} style={body}>
                <InlineText nodes={b.children} />
              </Serif>
            );
          case 'pullquote':
            return (
              <View
                key={i}
                style={{
                  borderLeftWidth: 3,
                  borderLeftColor: t.quoteMark,
                  paddingLeft: 18,
                  paddingVertical: 6,
                  marginVertical: 10,
                }}
              >
                <Serif style={{ fontFamily: fonts.serifItalic, fontSize: 23, lineHeight: 33 }}>
                  <InlineText nodes={b.children} />
                </Serif>
                {b.attribution ? (
                  <Serif style={{ fontSize: 15, color: t.textMuted, marginTop: 6 }}>
                    — {b.attribution}
                  </Serif>
                ) : null}
              </View>
            );
          case 'list':
            return (
              <View key={i} style={{ gap: 8 }}>
                {b.items.map((item, j) => (
                  <View key={j} style={{ flexDirection: 'row' }}>
                    <Serif style={{ ...body, width: 26, color: t.accent }}>
                      {b.ordered ? `${j + 1}.` : '•'}
                    </Serif>
                    <Serif style={{ ...body, flex: 1 }}>
                      <InlineText nodes={item} />
                    </Serif>
                  </View>
                ))}
              </View>
            );
          case 'rule':
            return (
              <View key={i} style={{ height: 1, backgroundColor: t.rule, marginVertical: 12 }} />
            );
          case 'image':
            // Lessons ship with generative heroes only; inline images are a web feature for now.
            return b.caption ? (
              <Serif key={i} style={{ fontSize: 14, color: t.textMuted, fontStyle: 'italic' }}>
                {b.alt}
              </Serif>
            ) : null;
        }
      })}
    </View>
  );
}
