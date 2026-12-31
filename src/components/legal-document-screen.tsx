import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

type Palette = Record<keyof typeof Colors.light, string>;

type Props = {
  title: string;
  content: string;
};

function cleanMarkdown(value: string) {
  return value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/\*\*/g, '').replace(/`/g, '').trim();
}

export default function LegalDocumentScreen({ title, content }: Props) {
  const { colors: palette } = useAppearance();
  const styles = createStyles(palette);
  const lines = content.split(/\r?\n/);
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.back}
        >
          <ChevronLeft size={22} color={palette.text} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.draftBanner}>
          <Text style={styles.draftText}>DRAFT — NOT APPROVED FOR PUBLICATION</Text>
          <Text style={styles.draftDescription}>This is a working legal draft. It must receive qualified legal review and final approval before public launch.</Text>
        </View>
        {lines.map((line, index) => {
          const value = cleanMarkdown(line);
          if (!value || line.startsWith('# ') || value.includes('DRAFT — NOT APPROVED FOR PUBLICATION')) return null;
          if (line.startsWith('### ')) return <Text key={index} style={styles.subheading}>{cleanMarkdown(line.slice(4))}</Text>;
          if (line.startsWith('## ')) return <Text key={index} style={styles.heading}>{cleanMarkdown(line.slice(3))}</Text>;
          if (line.startsWith('> ')) return <Text key={index} style={styles.quote}>{cleanMarkdown(line.slice(2))}</Text>;
          if (line.startsWith('- ')) return <Text key={index} style={styles.bullet}>• {cleanMarkdown(line.slice(2))}</Text>;
          return <Text key={index} style={styles.paragraph}>{value}</Text>;
        })}
      </ScrollView>
    </View>
  );
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.background },
    header: { minHeight: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderColor: palette.border, backgroundColor: palette.backgroundElement },
    back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { color: palette.text, fontSize: 17, fontWeight: '800', marginLeft: 8 },
    content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 },
    draftBanner: { backgroundColor: palette.skyTint, borderRadius: 10, padding: 13, marginBottom: 18 },
    draftText: { color: palette.warning, fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
    draftDescription: { color: palette.textSecondary, fontSize: 11, lineHeight: 17, marginTop: 5 },
    heading: { color: palette.text, fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 8 },
    subheading: { color: palette.text, fontSize: 14, fontWeight: '800', marginTop: 15, marginBottom: 6 },
    paragraph: { color: palette.text, fontSize: 12, lineHeight: 19, marginBottom: 10 },
    bullet: { color: palette.text, fontSize: 12, lineHeight: 19, marginLeft: 8, marginBottom: 6 },
    quote: { color: palette.primary, backgroundColor: palette.surfaceAlt, borderRadius: 8, padding: 10, fontSize: 11, lineHeight: 17, marginBottom: 10 },
  });
}
