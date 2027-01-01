import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { router } from "expo-router";
import { ArrowLeft, Cpu, ShieldAlert } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppearance } from "@/contexts/appearance-context";
import { supabase } from "../../lib/supabase";

type Runtime = {
  enabled: boolean;
  synthetic_only: boolean;
  approved_providers: string[];
  global_daily_request_limit: number;
  global_monthly_request_limit: number;
  task_daily_request_limit: number;
  updated_at: string;
};
type ProviderBudget = {
  provider: string;
  daily_token_limit: number;
  monthly_token_limit: number;
  updated_at: string;
};
type QuotaBucket = {
  bucket_period: "day" | "month";
  bucket_key: string;
  task_key: string;
  request_count: number;
  token_count: number;
};
type UsageEvent = {
  id: string;
  task: string;
  provider: string;
  model: string;
  input_chars: number;
  input_tokens: number;
  output_tokens: number;
  reserved_tokens: number;
  usage_confirmed: boolean;
  latency_ms: number | null;
  outcome: string;
  created_at: string;
};
type MetricsResponse = {
  generatedAt: string;
  runtime: Runtime | null;
  providerBudgets: ProviderBudget[];
  quotaBuckets: QuotaBucket[];
  recentUsage: UsageEvent[];
  windowDays: number;
};

function readableError(error: unknown) {
  if (error && typeof error === "object" && "message" in error &&
      typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "AI operations data could not be loaded.";
}
function number(value: number) {
  return new Intl.NumberFormat().format(value);
}
function shortDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function AiOperationsScreen() {
  const { colors, fontFamily } = useAppearance();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { data: response, error: invokeError } =
        await supabase.functions.invoke<MetricsResponse>("loop-ai-admin-telemetry");
      if (invokeError) throw invokeError;
      setError("");
      if (!response || !Array.isArray(response.providerBudgets) ||
          !Array.isArray(response.quotaBuckets) || !Array.isArray(response.recentUsage)) {
        throw new Error("The AI operations endpoint returned an invalid response.");
      }
      setData(response);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const bucketValue = (provider: string, period: "day" | "month") =>
    data?.quotaBuckets.find(row => row.task_key === provider && row.bucket_period === period)?.token_count ?? 0;
  const requestCount = (period: "day" | "month") =>
    data?.quotaBuckets.find(row => row.task_key === "*" && row.bucket_period === period)?.request_count ?? 0;

  const text = colors.text;
  const muted = colors.textSecondary;
  const border = colors.border;
  const surface = colors.backgroundElement;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <View style={[styles.header, { borderColor: border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.back}>
          <ArrowLeft size={21} color={text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heading, { color: text, fontFamily }]}>AI operations</Text>
          <Text style={[styles.small, { color: muted, fontFamily }]}>Quota and usage · Admin only</Text>
        </View>
        <Cpu size={22} color={colors.primary} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24) + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
      >
        <View style={[styles.notice, { backgroundColor: colors.primaryTint, borderColor: border }]}>
          <ShieldAlert size={18} color={colors.primary} />
          <Text style={[styles.noticeText, { color: text, fontFamily }]}>
            Operational metadata only. This view never returns prompts, post text, private messages, or private community content. It does not control moderation decisions.
          </Text>
        </View>

        {loading && !data ? <ActivityIndicator color={colors.primary} style={{ marginTop: 28 }} /> : null}
        {error ? (
          <View style={[styles.error, { borderColor: colors.danger }]}>
            <Text style={[styles.body, { color: colors.danger, fontFamily }]}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }} style={{ paddingTop: 10 }}>
              <Text style={[styles.actionText, { color: colors.primary, fontFamily }]}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {data ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: text, fontFamily }]}>Runtime controls</Text>
              <Text style={[styles.small, { color: muted, fontFamily }]}>Read-only</Text>
            </View>
            <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
              <View style={styles.row}>
                <Text style={[styles.label, { color: text, fontFamily }]}>Gateway</Text>
                <Text style={[styles.value, { color: data.runtime?.enabled ? colors.success : colors.warning, fontFamily }]}>
                  {data.runtime?.enabled ? "Enabled in database" : "Disabled in database"}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.label, { color: text, fontFamily }]}>Input mode</Text>
                <Text style={[styles.value, { color: text, fontFamily }]}>{data.runtime?.synthetic_only ? "Synthetic tests only" : "Public reported content mode"}</Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.label, { color: text, fontFamily }]}>Approved providers</Text>
                <Text style={[styles.value, { color: text, fontFamily }]}>{data.runtime?.approved_providers.join(", ") || "None"}</Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.label, { color: text, fontFamily }]}>Requests today</Text>
                <Text style={[styles.value, { color: text, fontFamily }]}>{number(requestCount("day"))} / {number(data.runtime?.global_daily_request_limit ?? 0)}</Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.label, { color: text, fontFamily }]}>Requests this month</Text>
                <Text style={[styles.value, { color: text, fontFamily }]}>{number(requestCount("month"))} / {number(data.runtime?.global_monthly_request_limit ?? 0)}</Text>
              </View>
            </View>

            <Text style={[styles.sectionTitle, { color: text, fontFamily, marginTop: 22, marginBottom: 10 }]}>Provider token budgets</Text>
            {data.providerBudgets.map(budget => {
              const daily = bucketValue(budget.provider, "day");
              const monthly = bucketValue(budget.provider, "month");
              return (
                <View key={budget.provider} style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
                  <Text style={[styles.provider, { color: text, fontFamily }]}>{budget.provider}</Text>
                  <View style={styles.row}>
                    <Text style={[styles.label, { color: muted, fontFamily }]}>Daily usage</Text>
                    <Text style={[styles.value, { color: text, fontFamily }]}>{number(daily)} / {number(budget.daily_token_limit)} tokens</Text>
                  </View>
                  <View style={styles.track}><View style={[styles.fill, { backgroundColor: colors.primary, width: `${Math.min(100, daily / budget.daily_token_limit * 100)}%` }]} /></View>
                  <View style={[styles.row, { marginTop: 12 }]}>
                    <Text style={[styles.label, { color: muted, fontFamily }]}>Monthly usage</Text>
                    <Text style={[styles.value, { color: text, fontFamily }]}>{number(monthly)} / {number(budget.monthly_token_limit)} tokens</Text>
                  </View>
                  <View style={styles.track}><View style={[styles.fill, { backgroundColor: colors.primary, width: `${Math.min(100, monthly / budget.monthly_token_limit * 100)}%` }]} /></View>
                </View>
              );
            })}
            {data.providerBudgets.length === 0 ? <Text style={[styles.body, { color: muted, fontFamily }]}>No provider budgets are configured.</Text> : null}

            <Text style={[styles.sectionTitle, { color: text, fontFamily, marginTop: 22, marginBottom: 10 }]}>Recent usage</Text>
            <Text style={[styles.small, { color: muted, fontFamily, marginBottom: 10 }]}>Latest {data.recentUsage.length} events in the last {data.windowDays} days</Text>
            {data.recentUsage.map(event => (
              <View key={event.id} style={[styles.event, { backgroundColor: surface, borderColor: border }]}>
                <View style={styles.row}>
                  <Text style={[styles.provider, { color: text, fontFamily }]}>{event.provider}</Text>
                  <Text style={[styles.status, { color: event.outcome === "succeeded" ? colors.success : colors.warning, fontFamily }]}>{event.outcome.replace(/_/g, " ")}</Text>
                </View>
                <Text style={[styles.small, { color: muted, fontFamily }]}>{event.model} · {event.task}</Text>
                <Text style={[styles.body, { color: text, fontFamily, marginTop: 7 }]}>
                  {event.usage_confirmed ? `${number(event.input_tokens + event.output_tokens)} confirmed tokens` : `${number(event.reserved_tokens)} reserved tokens · usage unconfirmed`}
                  {event.latency_ms === null ? "" : ` · ${number(event.latency_ms)} ms`}
                </Text>
                <Text style={[styles.small, { color: muted, fontFamily, marginTop: 4 }]}>{shortDate(event.created_at)}</Text>
              </View>
            ))}
            {data.recentUsage.length === 0 ? <Text style={[styles.body, { color: muted, fontFamily }]}>No usage events recorded in this window.</Text> : null}
            <Text style={[styles.small, { color: muted, fontFamily, marginTop: 12 }]}>Last refreshed: {shortDate(data.generatedAt)}</Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 66, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  heading: { fontSize: 20, fontWeight: "800" },
  small: { fontSize: 11, lineHeight: 17 },
  body: { fontSize: 13, lineHeight: 20 },
  sectionTitle: { fontSize: 17, fontWeight: "800" },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 22, marginBottom: 10 },
  notice: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18 },
  card: { padding: 14, borderWidth: 1, borderRadius: 13, marginBottom: 10 },
  event: { padding: 13, borderWidth: 1, borderRadius: 11, marginBottom: 9 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 7 },
  label: { flex: 1, fontSize: 12 },
  value: { flexShrink: 1, textAlign: "right", fontSize: 12, fontWeight: "700" },
  provider: { fontSize: 13, fontWeight: "800" },
  status: { fontSize: 10, fontWeight: "800", textTransform: "capitalize" },
  track: { height: 6, borderRadius: 5, backgroundColor: "#00000012", overflow: "hidden", marginTop: 7 },
  fill: { height: 6, borderRadius: 5 },
  error: { padding: 13, borderWidth: 1, borderRadius: 10, marginTop: 14 },
  actionText: { fontSize: 12, fontWeight: "800" },
});
