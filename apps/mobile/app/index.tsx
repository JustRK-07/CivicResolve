import {
  useProof,
  usePassport,
  useQueue,
  useMatch,
  useTracker,
  risk,
  radarColor,
} from "@civic/contracts";
import Svg, {
  Image as MapPhoto,
  G,
  Path,
  Circle,
  Text as Caption,
  Line,
} from "react-native-svg";
import {
  homeActions,
  journey as j,
  reviewNotes,
  passportText,
  radarText,
  legend,
  signInError,
  referenceError,
  milestone,
  localDate,
  mapCopy,
  mapFrame,
  pinPath,
  statusLabel,
  localizeError,
  quickChips,
  voiceLabel,
  categoryText,
  urgencyText,
  zoneText,
} from "@civic/design";
import {
  Image,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState, useRef, useEffect } from "react";
import {
  labels,
  threadLabels,
  welcome,
  Locale,
  teal,
  nandedTalukas,
  talukaName,
} from "@civic/design";
import type {
  CallbackContact,
  CaseThreadState,
  RegionalAdvisory,
  Ticket,
} from "@civic/contracts";
import { Client, fields, useChat } from "@civic/contracts";
import { randomUUID, digest, CryptoDigestAlgorithm } from "expo-crypto";
import {
  useAudioRecorder,
  RecordingPresets,
  AudioModule,
  setAudioModeAsync,
  useAudioRecorderState,
} from "expo-audio";
import { File, Paths } from "expo-file-system";
import * as Photos from "expo-image-picker";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import Animated, {
  FadeIn,
  useReducedMotion,
  withRepeat,
  withTiming,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { vault } from "../app-storage";
const endpoint =
  process.env.EXPO_PUBLIC_API_URL ?? (__DEV__ ? "http://10.0.2.2:8741" : "");
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f8faf7" },
  row: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  pad: { padding: 16, gap: 12 },
  heading: { fontSize: 27, fontWeight: "700", color: "#163738" },
  body: { fontSize: 16, color: "#163738", lineHeight: 24 },
  sub: { fontSize: 13, color: "#526765" },
  button: {
    maxWidth: "100%",
    paddingHorizontal: 13,
    paddingVertical: 12,
    minHeight: 46,
    justifyContent: "center",
    backgroundColor: "#e0eeeb",
    borderRadius: 14,
  },
  input: {
    padding: 13,
    borderWidth: 1,
    borderColor: "#c6dad5",
    backgroundColor: "white",
    color: "#122f32",
    borderRadius: 14,
    fontSize: 16,
    minHeight: 48,
  },
  card: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#dce8e5",
    gap: 12,
  },
  bubble: { borderRadius: 18, padding: 14, maxWidth: "90%", marginVertical: 6 },
  orb: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: teal,
    borderWidth: 8,
    borderColor: "#75d9c8",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  sheet: {
    backgroundColor: "#fbfcfa",
    maxHeight: "86%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingBottom: 24,
  },
});
const TTS_LANG: Record<string, string> = {
  en: "en-IN",
  mr: "mr-IN",
  hi: "hi-IN",
};
let speechRequest = 0;
async function speakText(text?: string, lang?: string) {
  if (!text) return;
  try {
    const request = ++speechRequest;
    await Speech.stop();
    if (request !== speechRequest) return;
    Speech.speak(text, { language: TTS_LANG[lang ?? ""] ?? "en-IN" });
  } catch {
    /* speech engine unavailable; text remains visible */
  }
}
function stopSpeaking() {
  try {
    speechRequest++;
    void Speech.stop().catch(() => {});
  } catch {
    /* ignore */
  }
}
function Button({
  title,
  press,
  primary = false,
  disabled = false,
  label,
}: {
  title: string;
  press: () => void;
  primary?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        s.button,
        primary && { backgroundColor: teal },
        { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 },
      ]}
      onPress={press}
    >
      <Text
        style={{
          color: primary ? "white" : "#114c46",
          fontWeight: "600",
          textAlign: "center",
          fontSize: 15,
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
function ComposerSnow() {
  const reduced = useReducedMotion(),
    offset = useSharedValue(0);
  useEffect(() => {
    offset.value = reduced
      ? 0
      : withRepeat(withTiming(32, { duration: 4500 }), -1, false);
  }, [reduced]);
  const fall = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={{ alignItems: "center", overflow: "hidden", height: 26 }}
    >
      {!reduced && (
        <Animated.View
          style={[{ position: "absolute", width: "100%", top: -32 }, fall]}
        >
          {Array.from({ length: 32 }, (_, i) => (
            <View
              key={i}
              style={{
                position: "absolute",
                top: (i % 16) * 2 + Math.floor(i / 16) * 32,
                left: `${((i % 16) * 37) % 100}%`,
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: "#82cbbf",
              }}
            />
          ))}
        </Animated.View>
      )}
    </View>
  );
}
function Orb({ active }: { active: boolean }) {
  const reduced = useReducedMotion(),
    scale = useSharedValue(1);
  useEffect(() => {
    scale.value =
      active && !reduced
        ? withRepeat(withTiming(1.12, { duration: 680 }), -1, true)
        : 1;
  }, [active, reduced]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return (
    <Animated.View style={[s.orb, style]}>
      <View
        style={{
          backgroundColor: "#bceee5",
          width: 24,
          height: 24,
          borderRadius: 12,
        }}
      />
    </Animated.View>
  );
}
function Sheet({
  close,
  children,
}: {
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible transparent animationType="none" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#06212677",
        }}
      >
        <Pressable
          accessibilityLabel="Close"
          onPress={close}
          style={{ flex: 1 }}
        />
        <View style={s.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.pad}
          >
            {children}
            <Button title="×" label="Close" press={close} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
function Tracking({ c, r, lang }: { c: Client; r?: Ticket; lang: Locale }) {
  const [ref, change] = useState(r?.ref ?? "");
  const [audit, show] = useState(false);
  const { steps, error: problem } = useTracker(c, ref, r?.version);
  const error = referenceError(lang, ref, problem);
  return (
    <View style={{ gap: 10 }}>
      <Text style={[s.body, { fontWeight: "700" }]}>
        {r ? "TrustLoop · " : ""}
        {j(lang, r ? "timeline" : "track")}
      </Text>
      {!r && (
        <>
          <TextInput
            style={s.input}
            maxLength={19}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel={j(lang, "reference")}
            placeholder={j(lang, "reference") + " · CR-…"}
            value={ref}
            onChangeText={(x) => change(x.trim().toUpperCase())}
          />
          {c.following.map((f) => (
            <View key={f.ref} style={{ gap: 8 }}>
              <Button
                title={[
                  j(lang, "following"),
                  talukaName(f.zone, lang),
                  f.category,
                  statusLabel(f.state, lang),
                ].join(" · ")}
                press={() => change(f.ref)}
              />
              {f.can_signal && ref === f.ref && (
                <>
                  <Text style={s.body}>
                    Civic Proof Circle · {j(lang, "signal")}
                  </Text>
                  <Button
                    title={j(lang, "activeSignal")}
                    press={() => c.signal(f, "active")}
                  />
                  <Button
                    title={j(lang, "fixedSignal")}
                    press={() => c.signal(f, "fixed")}
                  />
                </>
              )}
            </View>
          ))}
        </>
      )}
      {error && <Text style={s.sub}>{error}</Text>}
      {steps.length > 0 && <Text style={s.sub}>{j(lang, "trust")}</Text>}
      {steps.map((step) => (
        <View
          key={step.audit}
          style={{ paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: teal }}
        >
          <Text style={s.body}>
            {milestone(lang, step.stage)}{" "}
            {step.target && localDate(lang, step.target)}
          </Text>
          <Text style={s.sub}>
            {milestone(lang, step.role)} · {step.department} ·{" "}
            {localDate(lang, step.at)}
          </Text>
          {audit && (
            <Text selectable style={s.sub}>
              {step.audit}
            </Text>
          )}
        </View>
      ))}
      {!!steps.length && (
        <Button
          title={j(lang, "audit") + (audit ? " −" : " +")}
          press={() => show(!audit)}
        />
      )}
    </View>
  );
}
function CaseReview({ c, r, lang }: { c: Client; r: Ticket; lang: Locale }) {
  const t = labels[lang],
    proof = useProof(c, r);
  const item = c.catalog?.items.find(
    (i) => i.code === r.category && i.zone === r.zone,
  );
  const photos = proof.photos;
  return (
    <View style={s.card}>
      <Text style={{ color: teal, fontWeight: "700" }}>
        {statusLabel(r.state, lang)} · {talukaName(r.zone, lang)}
      </Text>
      <Text style={[s.body, { fontSize: 21, fontWeight: "700" }]}>
        {item?.label ?? r.category}
      </Text>
      <Text selectable style={s.body}>
        {r.ref}
      </Text>
      <Text style={s.sub}>
        {j(lang, "due")} · {localDate(lang, r.deadline)}
      </Text>
      {proof.loading && <Text>{j(lang, "loading")}</Text>}
      {proof.failed && (
        <>
          <Text accessibilityRole="alert">{j(lang, "failed")}</Text>
          <Button title={t[25]} press={proof.retry} />
        </>
      )}
      {photos?.after &&
        (["before", "after"] as const).map((k) => (
          <View key={k}>
            <Text style={s.body}>{j(lang, k)}</Text>
            {photos[k] ? (
              <Image
                accessibilityLabel={j(lang, k)}
                source={{ uri: "data:image/jpeg;base64," + photos[k] }}
                style={{
                  width: "100%",
                  height: 180,
                  backgroundColor: "#edf3f1",
                  borderRadius: 12,
                }}
                resizeMode="contain"
              />
            ) : (
              <Text style={s.sub}>{j(lang, "absent")}</Text>
            )}
          </View>
        ))}
      {r.state === "RESOLVED" && !c.pending.some((p) => p.op.ref === r.ref) && (
        <>
          <Text style={s.body}>{j(lang, "proof")}</Text>
          <Button
            title={t[40]}
            disabled={c.busy}
            press={() =>
              Alert.alert(t[40], j(lang, "reopen"), [
                { text: t[15] },
                { text: t[10], onPress: () => c.action(r, "dispute") },
              ])
            }
          />
          <Button
            title={t[11]}
            primary
            disabled={c.busy || !photos || !c.online}
            press={() => c.action(r, "confirm-resolution")}
          />
        </>
      )}
      <CaseThread c={c} t={t} lang={lang} r={r} role="citizen" />
      {!r.restricted && <Tracking c={c} r={r} lang={lang} />}
    </View>
  );
}
function Estimate({ c, r }: { c: Client; r: Ticket }) {
  const [hours, set] = useState("");
  if (r.estimate)
    return <Text>ETA · {new Date(r.estimate).toLocaleString()}</Text>;
  return (
    <View style={s.row}>
      <TextInput
        style={[s.input, { flex: 1 }]}
        placeholder="Hours to completion"
        keyboardType="numeric"
        value={hours}
        onChangeText={set}
      />
      <Button
        title="Share ETA"
        disabled={c.busy || !(Number(hours) > 0)}
        press={() =>
          c.estimate(r, new Date(Date.now() + Number(hours) * 3600000))
        }
      />
    </View>
  );
}
function JoinReport({ c, lang }: { c: Client; lang: Locale }) {
  const match = useMatch(c, true);
  return match ? (
    <View style={s.card}>
      <Text>
        {match.count
          ? match.count + " " + j(lang, "reports")
          : j(lang, "similar")}{" "}
        · {c.current?.draft.zone} · {c.current?.draft.category} ·{" "}
        {new Date(match.created).toLocaleString()}
      </Text>
      <Text style={s.sub}>{j(lang, "follow")}</Text>
      <Button
        title={j(lang, "join")}
        disabled={c.busy}
        press={() => c.join(match)}
      />
    </View>
  ) : null;
}
function Editor({
  c,
  t,
  lang,
  close,
}: {
  c: Client;
  t: string[];
  lang: Locale;
  close: () => void;
}) {
  const h = c.current!,
    [d, set] = useState(fields(h.draft)),
    [pick, choose] = useState<"zone" | "category" | "urgency">();
  const items = c.catalog?.items ?? [];
  const valid =
    d.description.trim().length >= 2 &&
    items.some((i) => i.code === d.category && i.zone === d.zone) &&
    !!d.affected &&
    d.urgency !== "unknown";
  const dirty =
    JSON.stringify(fields(h.draft)) !== JSON.stringify(d) ||
    h.pack !== c.catalog?.pack;
  const [search, filter] = useState("");
  const categories = new Map(
    items.map((i) => [i.code, categoryText(i.code, lang, i.label)]),
  );
  const keys =
    pick === "zone"
      ? Array.from(new Set(items.map((i) => i.zone)))
      : pick === "category"
        ? Array.from(categories.keys())
        : ["low", "normal", "high"];
  function locate() {
    Alert.alert(
      t[5],
      "Use the device geocoder to suggest a town? Only the selected town goes to CivicResolve.",
      [
        { text: t[15] },
        {
          text: t[5],
          onPress: () =>
            c.run(async () => {
              if (!(await Location.requestForegroundPermissionsAsync()).granted)
                throw Error(t[27]);
              const location = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Low,
              });
              const [place] = await Location.reverseGeocodeAsync(
                location.coords,
              );
              const match = items.find((i) =>
                [place?.city, place?.subregion].includes(i.zone),
              );
              if (!match) throw Error(t[5]);
              set({ ...d, zone: match.zone });
            }),
        },
      ],
    );
  }
  return (
    <Sheet close={close}>
      <Text style={s.heading}>{t[16]}</Text>
      {pick ? (
        <>
          <TextInput
            style={s.input}
            value={search}
            onChangeText={filter}
            placeholder="Search"
          />
          {keys
            .filter((k) =>
              (k + " " + (pick === "category" ? categories.get(k) : ""))
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .slice(0, 100)
            .map((k) => (
              <Button
                key={k}
                title={
                  pick === "category"
                    ? categories.get(k)!
                    : pick === "urgency"
                      ? urgencyText(k, lang)
                      : pick === "zone"
                        ? zoneText(k, lang)
                        : k
                }
                press={() => {
                  set({ ...d, [pick]: k });
                  filter("");
                  choose(undefined);
                }}
              />
            ))}
        </>
      ) : (
        <>
          <Text style={s.sub}>
            {c.isLocal ? t[18] : t[26]} {h.draft.entities?.join(" ")}
          </Text>
          <TextInput
            style={s.input}
            multiline
            accessibilityLabel={t[9]}
            value={d.description}
            onChangeText={(description) => set({ ...d, description })}
          />
          <Button
            title={t[6] + " · " + (categories.get(d.category) || "—")}
            press={() => choose("category")}
          />
          <View style={s.row}>
            <Button
              title={t[5] + " · " + (d.zone || "—")}
              press={() => choose("zone")}
            />
            {c.online && <Button title="◎ GPS" press={locate} />}
          </View>
          <Button
            title={t[7] + " · " + d.urgency}
            press={() => choose("urgency")}
          />
          <Text>{t[8]}</Text>
          <TextInput
            style={s.input}
            value={d.affected?.toString() ?? ""}
            accessibilityLabel={t[8]}
            keyboardType="number-pad"
            onChangeText={(n) => set({ ...d, affected: Number(n) || null })}
          />
          <Button
            primary
            disabled={!valid || c.busy}
            title={dirty ? t[2] : t[3]}
            press={() => {
              close();
              void (dirty ? c.save(d) : c.confirm());
            }}
          />
        </>
      )}
    </Sheet>
  );
}
const threadStyles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 4 },
  toggle: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#e0eeeb",
  },
  msg: {
    borderWidth: 1,
    borderColor: "#dce8e5",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "#f8faf7",
    gap: 4,
  },
  msgMine: { borderColor: "#9ccfc7", backgroundColor: "#eaf6f3" },
  meta: { fontSize: 12, color: "#526765" },
  body: { fontSize: 15, color: "#163738", lineHeight: 21 },
  box: {
    borderWidth: 1,
    borderColor: "#dce8e5",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "#f8faf7",
    gap: 8,
  },
  note: { fontSize: 13, color: "#526765" },
  notice: {
    borderWidth: 1,
    borderColor: "#e5c07b",
    backgroundColor: "#fbf4e2",
    borderRadius: 10,
    padding: 8,
  },
  rowCheck: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#8bb5ae",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkOn: { backgroundColor: teal, borderColor: teal },
  reveal: { backgroundColor: "#e8f4f1", borderRadius: 10, padding: 8, gap: 4 },
});
function CaseThread({
  c,
  t,
  lang,
  r,
  role,
}: {
  c: Client;
  t: string[];
  lang: Locale;
  r: Ticket;
  role: "citizen" | "staff";
}) {
  const tl = threadLabels[lang];
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<CaseThreadState | null>(null);
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [revealed, setRevealed] = useState<CallbackContact | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const caseEvents = c.events.filter((e) => e.kind.startsWith("case.")).length;
  const protectedCase = !!r.hidden || !!r.restricted;
  const apply = (next: CaseThreadState) => {
    setThread(next);
    if (next.callback_state !== "shared") setRevealed(null);
  };
  async function refresh() {
    try {
      apply(await c.getThread(r.ref));
    } catch (e) {
      c.fail(e instanceof Error ? e.message : "Unavailable");
    }
  }
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    c.getThread(r.ref)
      .then((next) => {
        if (alive) apply(next);
      })
      .catch((e) => {
        if (alive) c.fail(e instanceof Error ? e.message : "Unavailable");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, r.ref, caseEvents, c.stamp]);
  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open]);
  const quota = thread?.quota;
  const cooldownSec = quota?.cooldown_until
    ? Math.max(
        0,
        Math.ceil((new Date(quota.cooldown_until).getTime() - nowMs) / 1000),
      )
    : 0;
  const unansweredBlocked = !!quota && quota.unanswered_remaining <= 0;
  const capBlocked =
    !!quota &&
    (quota.hour_remaining <= 0 ||
      quota.day_remaining <= 0 ||
      quota.episode_remaining <= 0);
  const closed = r.state === "CLOSED";
  useEffect(() => {
    if (
      !open ||
      !c.online ||
      (revealed &&
        (revealed.expires !== thread?.callback_expires ||
          Date.parse(revealed.expires) <= nowMs))
    )
      setRevealed(null);
  }, [open, c.online, revealed, thread?.callback_expires, nowMs]);
  useEffect(() => {
    setRevealed(null);
    setContact("");
    setConsent(false);
    setReply("");
    setNote("");
    setThread(null);
  }, [r.ref]);
  const sendBlocked =
    closed || (!!quota && (cooldownSec > 0 || unansweredBlocked || capBlocked));
  const blockText =
    cooldownSec > 0
      ? `${tl.wait} ${cooldownSec}s…`
      : unansweredBlocked
        ? tl.waitingForReply
        : capBlocked
          ? tl.limitReached
          : "";
  const showAnonymous = protectedCase || (!!thread && !thread.callback_allowed);
  return (
    <View style={threadStyles.wrap}>
      {showAnonymous && (
        <View style={threadStyles.notice}>
          <Text style={threadStyles.note}>{tl.anonymousOnly}</Text>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={threadStyles.toggle}
        onPress={() => setOpen(!open)}
      >
        <Text style={{ color: "#114c46", fontWeight: "700", fontSize: 15 }}>
          {tl.caseThread} ·{" "}
          {role === "citizen" ? tl.messageOfficer : tl.replyToCitizen}
        </Text>
      </Pressable>
      {open && (
        <View style={{ gap: 8 }}>
          {loading && !thread && (
            <Text style={threadStyles.note}>{tl.loading}</Text>
          )}
          {thread && (
            <>
              {thread.messages.length === 0 && (
                <Text style={threadStyles.note}>{tl.noMessages}</Text>
              )}
              {thread.messages.map((m) => (
                <View
                  key={m.id}
                  style={[threadStyles.msg, m.mine && threadStyles.msgMine]}
                >
                  <View style={s.row}>
                    <Text
                      style={{
                        fontWeight: "700",
                        fontSize: 12,
                        color: "#114c46",
                      }}
                    >
                      {m.sender}
                    </Text>
                    <Text style={threadStyles.meta}>
                      {new Date(m.at).toLocaleString()}
                    </Text>
                    {m.kind !== "message" && (
                      <Text style={threadStyles.meta}>
                        {m.kind.replace(/_/g, " ")}
                      </Text>
                    )}
                  </View>
                  <Text selectable style={threadStyles.body}>
                    {m.body}
                  </Text>
                  {m.audit && (
                    <Text style={threadStyles.meta}>
                      {tl.auditRecorded} · {m.audit}
                    </Text>
                  )}
                  <Text style={threadStyles.meta}>{tl.mockNotify}</Text>
                </View>
              ))}
              <TextInput
                multiline
                style={s.input}
                accessibilityLabel={tl.reply}
                placeholder={tl.maskingNote}
                value={reply}
                onChangeText={setReply}
              />
              <Text style={threadStyles.note}>{tl.maskingNote}</Text>
              {role === "citizen" && quota && (
                <Text style={threadStyles.note}>
                  {quota.unanswered_remaining} {tl.repliesLeft} ·{" "}
                  {quota.hour_remaining}/5 {tl.thisHour}
                </Text>
              )}
              {sendBlocked && blockText && (
                <Text style={threadStyles.note}>{blockText}</Text>
              )}
              {!c.online && <Text style={threadStyles.note}>{tl.offline}</Text>}
              <Button
                primary
                title={tl.sendMessage}
                disabled={
                  !c.online || c.busy || reply.trim().length < 2 || sendBlocked
                }
                press={() =>
                  void c.run(async () => {
                    await c.sendThreadMessage(r.ref, reply.trim());
                    setReply("");
                    await refresh();
                  })
                }
              />
              {role === "citizen" && quota && (
                <View style={threadStyles.box}>
                  <Button
                    title={tl.escalate}
                    disabled={!quota.can_escalate || c.busy}
                    press={() =>
                      void c.run(async () => {
                        await c.escalateCase(r.ref);
                        await refresh();
                      })
                    }
                  />
                  {!quota.can_escalate && (
                    <Text style={threadStyles.note}>
                      {quota.escalate_reason === "cooldown"
                        ? tl.escalateCooldown
                        : tl.escalateHint}
                    </Text>
                  )}
                </View>
              )}
              {role === "citizen" &&
                thread.callback_allowed &&
                !closed &&
                thread.callback_state === "requested" && (
                  <View style={threadStyles.box}>
                    <Text style={{ fontWeight: "700" }}>{tl.shareContact}</Text>
                    <TextInput
                      style={s.input}
                      accessibilityLabel={tl.contact}
                      placeholder={tl.contactPlaceholder}
                      value={contact}
                      onChangeText={setContact}
                    />
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: consent }}
                      style={threadStyles.rowCheck}
                      onPress={() => setConsent(!consent)}
                    >
                      <View
                        style={[
                          threadStyles.check,
                          consent && threadStyles.checkOn,
                        ]}
                      >
                        {consent && (
                          <Text style={{ color: "white", fontSize: 13 }}>
                            ✓
                          </Text>
                        )}
                      </View>
                      <Text style={[threadStyles.note, { flex: 1 }]}>
                        {tl.consentShare}
                      </Text>
                    </Pressable>
                    {!consent && (
                      <Text style={threadStyles.note}>
                        {tl.consentRequired}
                      </Text>
                    )}
                    <Button
                      primary
                      title={tl.shareContact}
                      disabled={
                        !c.online ||
                        c.busy ||
                        !consent ||
                        contact.trim().length < 7
                      }
                      press={() =>
                        void c.run(async () => {
                          await c.shareCallback(r.ref, contact.trim());
                          setContact("");
                          setConsent(false);
                          await refresh();
                        })
                      }
                    />
                  </View>
                )}
              {role === "citizen" &&
                thread.callback_allowed &&
                thread.callback_state === "shared" && (
                  <View style={threadStyles.box}>
                    <Text style={threadStyles.note}>
                      {tl.contactShared} · {tl.expiry}
                      {thread.callback_expires
                        ? `: ${new Date(thread.callback_expires).toLocaleString()}`
                        : ""}
                    </Text>
                    <Button
                      title={tl.revokeContact}
                      press={() =>
                        void c.run(async () => {
                          await c.revokeCallback(r.ref);
                          await refresh();
                        })
                      }
                    />
                  </View>
                )}
              {role === "staff" && !closed && thread.callback_allowed && (
                <View style={threadStyles.box}>
                  <Text style={{ fontWeight: "700" }}>
                    {tl.requestCallback}
                  </Text>
                  <TextInput
                    style={s.input}
                    accessibilityLabel={tl.callbackNote}
                    placeholder={tl.callbackNote}
                    value={note}
                    onChangeText={setNote}
                  />
                  <Button
                    title={tl.requestCallback}
                    disabled={!c.online || c.busy}
                    press={() =>
                      void c.run(async () => {
                        await c.requestCallback(r.ref, note.trim());
                        setNote("");
                        await refresh();
                      })
                    }
                  />
                  {thread.callback_state === "shared" && (
                    <View style={{ gap: 6 }}>
                      <Text style={threadStyles.note}>
                        {tl.contactShared} · {tl.expiry}
                        {thread.callback_expires
                          ? `: ${new Date(thread.callback_expires).toLocaleString()}`
                          : ""}
                      </Text>
                      <Button
                        title={tl.viewContact}
                        disabled={!c.online || c.busy}
                        press={() =>
                          Alert.alert(tl.viewContact, tl.accessConfirm, [
                            { text: t[15] },
                            {
                              text: tl.viewContact,
                              onPress: () =>
                                void c.run(async () => {
                                  setRevealed(await c.viewCallback(r.ref));
                                }),
                            },
                          ])
                        }
                      />
                      {revealed && (
                        <View style={threadStyles.reveal}>
                          <Text selectable style={{ fontWeight: "700" }}>
                            {tl.contact}: {revealed.contact}
                          </Text>
                          <Text style={threadStyles.note}>
                            {tl.verifiedConsent} · {tl.consentedAt}:{" "}
                            {new Date(revealed.consented_at).toLocaleString()}
                          </Text>
                          <Text style={threadStyles.note}>
                            {tl.expires}:{" "}
                            {new Date(revealed.expires).toLocaleString()}
                          </Text>
                          <Text style={threadStyles.note}>
                            {tl.accessAudit}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}
function sevColor(sev?: string | null) {
  return sev === "HIGH"
    ? "#b3261e"
    : sev === "MEDIUM"
      ? "#c07a12"
      : sev === "LOW"
        ? "#2f8a5f"
        : "#3b7ea1";
}
function etaText(a: RegionalAdvisory, t: string[], lang: Locale) {
  if (a.status === "RESOLVED" || a.eta_state === "RESOLVED") return t[38];
  if (a.status === "CANCELLED") return "—";
  if (a.eta_state === "UNKNOWN" || !a.estimated_completion_at)
    return `${t[59]} —`;
  const ms = new Date(a.estimated_completion_at).getTime() - Date.now();
  const dur = (v: number) => {
    const totalH = Math.floor(v / 3600000);
    const d = Math.floor(totalH / 24);
    const h = totalH % 24;
    const m = Math.floor((v % 3600000) / 60000);
    return d ? `${d}d ${h}h` : `${h}h ${m}m`;
  };
  if (a.eta_state === "OVERDUE" || ms < 0)
    return `${t[37]} ${dur(Math.abs(ms))}`;
  return `${t[36]} · ${dur(ms)}${lang === "en" ? "" : ""}`;
}
function MapSheet({
  c,
  t,
  lang,
  initialZone,
  close,
  onAsk,
  onReport,
}: {
  c: Client;
  t: string[];
  lang: Locale;
  initialZone: string;
  close: () => void;
  onAsk: (z: string) => void;
  onReport: (z: string) => void;
}) {
  const [zone, setZone] = useState(initialZone);
  const [heat, showHeat] = useState(false);
  const [satellite, switchLayer] = useState(true);
  const [zoom, setZoom] = useState(1);
  const copy = mapCopy[lang];
  const { viewBox, markers } = mapFrame(zone, zoom);
  const town = nandedTalukas.find((t) => t.zone === zone);
  useEffect(() => {
    void c.loadRegions();
  }, []);
  useEffect(() => {
    if (zone) void c.loadRegion(zone);
  }, [zone]);
  const detail = c.region && c.region.zone === zone ? c.region : null;
  const summary = (z: string) => c.regions.find((r) => r.zone === z);
  return (
    <Sheet close={close}>
      <Text style={s.heading}>{t[52]}</Text>
      <Button
        primary={heat}
        title={j(lang, "radar")}
        press={() => showHeat(!heat)}
      />
      {heat && (
        <>
          <Text style={s.body}>{radarText(c, zone, lang)}</Text>
          <View style={s.row}>
            {legend.map((item) => (
              <View key={item.key} style={s.row}>
                <View
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: 6,
                    backgroundColor: item.color,
                  }}
                />
                <Text style={s.sub}>{j(lang, item.key)}</Text>
              </View>
            ))}
          </View>
        </>
      )}
      <Text style={s.sub}>
        {t[58]}
        {c.region?.offline
          ? ` · ${t[44]} · ${new Date(c.regionsAt).toLocaleString()}`
          : ""}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.row}
      >
        {nandedTalukas.map((tk) => (
          <Button
            key={tk.zone}
            title={tk.names[lang]}
            primary={zone === tk.zone}
            press={() => setZone(tk.zone)}
          />
        ))}
      </ScrollView>
      <View style={[s.row, { flexWrap: "wrap" }]}>
        <Button
          title={copy[0]}
          primary={satellite}
          press={() => switchLayer(true)}
        />
        <Button
          title={copy[1]}
          primary={!satellite}
          press={() => switchLayer(false)}
        />
        <Button
          title="−"
          label={copy[4]}
          disabled={zoom === 1}
          press={() => setZoom(zoom - 1)}
        />
        <Button
          title="+"
          label={copy[3]}
          disabled={zoom === 3}
          press={() => setZoom(zoom + 1)}
        />
        <Button title="⛶" label={copy[5]} press={() => setZoom(1)} />
      </View>
      <View
        style={{
          aspectRatio: 1,
          width: "100%",
          borderRadius: 18,
          overflow: "hidden",
          backgroundColor: "#e6f3f1",
        }}
      >
        <Svg width="100%" height="100%" viewBox={viewBox}>
          {satellite && (
            <MapPhoto
              href={require("../../../packages/design/nanded.jpg")}
              width={1000}
              height={1000}
            />
          )}
          {nandedTalukas.map((tk) => (
            <Path
              key={tk.zone}
              d={tk.path}
              fill={
                heat
                  ? radarColor(risk(summary(tk.zone))) + "b8"
                  : tk.zone === zone
                    ? "#ffcb4c66"
                    : satellite
                      ? "#062d3010"
                      : "#a2d3c7"
              }
              stroke={tk.zone === zone ? "#ffcd50" : "#ffffffe0"}
              strokeWidth={tk.zone === zone ? 6 : 3}
              onPress={() => setZone(tk.zone)}
            />
          ))}
          {markers.map((tk) => {
            const active = summary(tk.zone)?.active_advisories ?? 0;
            const chosen = zone === tk.zone;
            const [x, y] = tk.label;
            return (
              <G
                key={tk.zone}
                transform={tk.transform}
                onPress={() => setZone(tk.zone)}
              >
                <Line
                  x1={tk.x}
                  y1={tk.y - 15}
                  x2={x}
                  y2={y - 6}
                  stroke={satellite ? "white" : "#254640"}
                  strokeWidth={3}
                />
                <G x={tk.x} y={tk.y}>
                  <Path
                    d={pinPath}
                    fill={
                      chosen
                        ? "#ad391b"
                        : active
                          ? sevColor(summary(tk.zone)?.top_severity)
                          : "#123e3a"
                    }
                    stroke={chosen ? "#ffdd72" : "white"}
                    strokeWidth={chosen ? 6 : 3}
                  />
                  {active ? (
                    <Caption
                      fontSize={22}
                      fontWeight="bold"
                      fill="white"
                      y={-24}
                      textAnchor="middle"
                    >
                      {active}
                    </Caption>
                  ) : (
                    <Circle cy={-32} r={7} fill="white" />
                  )}
                </G>
                {[true, false].map((outline) => (
                  <Caption
                    key={String(outline)}
                    x={x}
                    y={y}
                    fontSize={26}
                    fontWeight="bold"
                    textAnchor="middle"
                    stroke={
                      outline
                        ? chosen
                          ? "#ffdf82"
                          : satellite
                            ? "#153932"
                            : "white"
                        : "none"
                    }
                    strokeWidth={7}
                    fill={chosen || !satellite ? "#143d37" : "white"}
                  >
                    {tk.names[lang]}
                  </Caption>
                ))}
              </G>
            );
          })}
        </Svg>
      </View>
      <Text style={s.body}>
        {town
          ? `${town.names[lang]} · ${town.lat.toFixed(3)}° N ${town.lon.toFixed(3)}° E`
          : copy[6]}
      </Text>
      <Text style={s.sub}>
        {copy[2]} · {satellite ? "NASA Terra MODIS · 2025-01-20 · " : ""}
        GeoNames · geoBoundaries / LGD
      </Text>
      {zone ? (
        detail ? (
          <>
            <Text style={s.sub}>
              {t[57]}: {new Date(detail.last_sync).toLocaleTimeString()}
              {detail.offline ? ` · ${t[44]}` : ""}
            </Text>
            <Text style={s.sub}>
              {t[35]} ({detail.advisories.length})
            </Text>
            {detail.advisories.length === 0 && (
              <Text style={s.sub}>{t[47]}</Text>
            )}
            {detail.advisories.map((a) => {
              const local = a.translations?.[lang] ?? {
                title: a.title,
                body: a.body,
              };
              return (
                <View key={a.id} style={s.card}>
                  <Text style={s.sub}>
                    {a.severity} · {a.status} · {etaText(a, t, lang)}
                  </Text>
                  <Text style={{ fontWeight: "700", fontSize: 16 }}>
                    {local.title}
                  </Text>
                  <Text style={s.body}>{local.body}</Text>
                  {a.estimated_completion_at && (
                    <Text style={s.sub}>
                      {t[59]}:{" "}
                      {new Date(a.estimated_completion_at).toLocaleString()}
                    </Text>
                  )}
                  {a.verified && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        Alert.alert(
                          t[39],
                          `${a.verified_label}\nUTC ${
                            a.verified_at
                              ? new Date(a.verified_at).toISOString()
                              : ""
                          }\n${
                            a.verified_at
                              ? new Date(a.verified_at).toLocaleString()
                              : ""
                          }\naudit ${a.audit_ref} · v${a.version}`,
                        )
                      }
                    >
                      <Text style={{ color: teal, fontWeight: "600" }}>
                        {t[39]}: {a.verified_label}
                      </Text>
                    </Pressable>
                  )}
                  <View style={s.row}>
                    <Button
                      title={`${t[40]} (${a.confirm_active_count})`}
                      press={() => c.voteAdvisory(zone, a.id, "STILL_ACTIVE")}
                    />
                    <Button
                      title={`${t[41]} (${a.confirm_fixed_count})`}
                      press={() =>
                        c.voteAdvisory(zone, a.id, "FIXED_CONFIRMED")
                      }
                    />
                  </View>
                </View>
              );
            })}
            <Text style={s.sub}>{t[48]}</Text>
            {detail.clusters.length === 0 ? (
              <Text style={s.sub}>{t[60]}</Text>
            ) : (
              detail.clusters.map((cl) => (
                <View key={cl.category} style={s.card}>
                  <Text style={{ fontWeight: "700" }}>
                    {cl.label} · {cl.count}
                  </Text>
                  <Text style={s.sub}>
                    {cl.status_summary} · {t[59]}{" "}
                    {cl.earliest_demo_sla
                      ? new Date(cl.earliest_demo_sla).toLocaleString()
                      : "—"}
                  </Text>
                </View>
              ))
            )}
            {c.auth?.role === "citizen" && (
              <View style={s.row}>
                <Button
                  primary
                  title={`${t[50]} ${talukaName(zone, lang)}`}
                  press={() => onReport(zone)}
                />
                <Button
                  title={`${t[49]} ${talukaName(zone, lang)}`}
                  press={() => onAsk(zone)}
                />
              </View>
            )}
          </>
        ) : (
          <Text style={s.sub}>…</Text>
        )
      ) : (
        <Text style={s.sub}>{t[35]}</Text>
      )}
    </Sheet>
  );
}
export default function Home() {
  const [snow, setSnow] = useState(true);
  const c = useChat(endpoint, randomUUID, vault);
  const queue = useQueue(c);
  const [signup, register] = useState(false),
    [repeat, again] = useState("");
  useEffect(() => {
    if (c.auth) {
      register(false);
      again("");
      set("");
    }
  }, [c.auth]);
  const [a, set] = useState("citizen"),
    [p, password] = useState(""),
    [lang, locale] = useState<Locale>("en"),
    [sheet, show] = useState<"history" | "edit" | "photo" | "map" | null>(null),
    [mapZone, setMapZone] = useState(""),
    [activity, expand] = useState(false),
    [recording, record] = useState(false);
  const rec = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const state = useAudioRecorderState(rec, 150),
    reduced = useReducedMotion();
  const t = labels[lang],
    tl = threadLabels[lang],
    ticket = c.ticket,
    events = c.events.filter((e) => e.chat === c.chat);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const list = useRef<FlatList>(null);
  const spoken = useRef(0);
  useEffect(() => {
    const latest = events
      .filter((e) => e.kind === "message.delta")
      .slice(-1)[0];
    spoken.current = latest?.seq ?? 0;
    return stopSpeaking;
  }, [c.chat, c.auth]);
  useEffect(() => {
    const bot = events.filter((e) => e.kind === "message.delta").slice(-1)[0];
    if (!bot || !c.voiceOut || bot.seq === spoken.current) return;
    spoken.current = bot.seq;
    speakText(bot.payload.text, bot.payload.lang ?? lang);
  }, [events, c.voiceOut]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (mode) => {
      if (mode === "active") void c.sync();
    });
    return () => listener.remove();
  }, [c.auth]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      stopSpeaking();
    },
    [],
  );
  async function stop(cancel = false) {
    if (timer.current) clearTimeout(timer.current);
    record(false);
    await rec.stop();
    await setAudioModeAsync({ allowsRecording: false });
    if (!rec.uri) return;
    const file = new File(rec.uri);
    try {
      if (cancel) return;
      if (file.size > 6000000) throw Error("6 MB");
      if (c.online) await c.voice(file);
      else if (c.secure)
        c.storeAudio({ base64: await file.base64(), mime: "audio/mp4" });
      else throw Error(t[27]);
    } finally {
      if (file.exists) file.delete();
    }
  }
  function mic() {
    if (recording) {
      void c.run(() => stop());
      return;
    }
    Alert.alert(
      t[19],
      "60 s · " +
        (c.online
          ? "Upload for local transcription"
          : "Encrypted pending recording"),
      [
        { text: t[15] },
        {
          text: t[19],
          onPress: () =>
            c.run(async () => {
              if (
                !(await AudioModule.requestRecordingPermissionsAsync()).granted
              )
                throw Error(t[27]);
              await setAudioModeAsync({ allowsRecording: true });
              await rec.prepareToRecordAsync();
              rec.record({ forDuration: 60 });
              record(true);
              timer.current = setTimeout(() => void c.run(() => stop()), 58000);
            }),
        },
      ],
    );
  }
  async function photo(camera: boolean) {
    show(null);
    if (camera && !(await Photos.requestCameraPermissionsAsync()).granted)
      throw Error(t[27]);
    const result = await (
      camera ? Photos.launchCameraAsync : Photos.launchImageLibraryAsync
    )({ mediaTypes: ["images"], quality: 0.72 });
    if (result.canceled) return;
    const file = new File(result.assets[0].uri);
    if (file.size > 5000000 || !["image/jpeg", "image/png"].includes(file.type))
      throw Error("JPEG / PNG · 5 MB");
    const hash = Array.from(
      new Uint8Array(
        await digest(CryptoDigestAlgorithm.SHA256, await file.bytes()),
      ),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    Alert.alert(
      t[20],
      "Attach privately or send to OCR.space for a smart draft?",
      [
        {
          text: j(lang, "smart"),
          onPress: () =>
            c.run(async () => {
              const done = await c.upload(
                await file.base64(),
                hash,
                file.type,
                file.size,
              );
              await c.photoReport(done.chat, done.id);
            }),
        },
        { text: t[15] },
        {
          text: t[20],
          onPress: () =>
            c.run(async () => {
              await c.upload(await file.base64(), hash, file.type, file.size);
            }),
        },
      ],
    );
  }
  function select(id: string) {
    expand(false);
    c.select(id);
    c.type("");
    show(null);
  }
  function askZone(z: string) {
    show(null);
    void c.regionPrompt(z, "ask", lang);
  }
  function reportZone(z: string) {
    show(null);
    void c.regionPrompt(z, "report", lang);
  }
  const language = (
    <Button
      title={lang === "en" ? "मराठी" : lang === "mr" ? "हिन्दी" : "EN"}
      press={() => locale(lang === "en" ? "mr" : lang === "mr" ? "hi" : "en")}
    />
  );
  const pending = c.pending.find((x) => x.op.local === c.chat);
  const chips = quickChips(
    c.current?.draft,
    c.catalog?.items ?? [],
    c.current?.draft.lang || lang,
  );
  const error = c.error ? (
    <Text accessibilityRole="alert" style={{ color: "#982722", padding: 8 }}>
      {c.auth
        ? localizeError(c.error, lang, c.errorCode)
        : signInError(lang, c.error)}
    </Text>
  ) : null;
  if (!c.auth)
    return (
      <SafeAreaView style={s.page}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.pad, { paddingTop: 32 }]}
        >
          <Orb active={c.busy} />
          <View style={s.row}>
            <Image
              source={require("../icon.png")}
              style={{ height: 36, width: 36 }}
            />
            <Text style={s.heading}>CivicResolve</Text>
          </View>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text style={[s.body, { flex: 1, fontWeight: "700" }]}>
              {signup ? j(lang, "create") : t[4]}
            </Text>
            {language}
          </View>
          {signup && <Text style={s.sub}>{j(lang, "help")}</Text>}
          <Text style={s.sub}>{t[22]}</Text>
          <TextInput
            style={s.input}
            accessibilityLabel={t[22]}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            value={a}
            onChangeText={set}
          />
          <Text style={s.sub}>{t[21]}</Text>
          <TextInput
            style={s.input}
            accessibilityLabel={t[21]}
            placeholder={t[21]}
            secureTextEntry
            value={p}
            onChangeText={password}
          />
          {signup && (
            <>
              <TextInput
                style={s.input}
                accessibilityLabel={j(lang, "repeat")}
                placeholder={j(lang, "repeat")}
                secureTextEntry
                value={repeat}
                onChangeText={again}
              />
            </>
          )}
          {error}
          {signup && !!repeat && repeat !== p && (
            <Text accessibilityRole="alert">{j(lang, "mismatch")}</Text>
          )}
          <Button
            primary
            title={signup ? j(lang, "submit") : t[4]}
            disabled={
              c.busy || !endpoint || !a.trim() || !p || (signup && repeat !== p)
            }
            press={() => {
              void c.signin(a, p, signup, repeat);
              again("");
              password("");
            }}
          />
          <Button
            title={j(lang, signup ? "back" : "create")}
            press={() => {
              register(!signup);
              set("");
              again("");
              password("");
              c.fail("");
            }}
          />
          <View style={s.card}>
            <Tracking c={c} lang={lang} />
          </View>
          <View style={s.row}>
            <Button
              title={"❄ " + mapCopy[lang][7]}
              primary={snow}
              press={() => setSnow(!snow)}
            />
          </View>
          <Text style={s.sub}>
            {endpoint ? "Synthetic demo" : "Configure EXPO_PUBLIC_API_URL"}
          </Text>
        </ScrollView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={s.page}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={[s.row, { padding: 10 }]}>
          <Button title="☰" label={t[12]} press={() => show("history")} />
          <Text style={[s.body, { flex: 1, fontWeight: "700" }]}>
            CivicResolve
          </Text>
          <Button
            title={c.voiceOut ? "🔊" : "🔇"}
            label={voiceLabel("autoSpeak", lang)}
            press={() => {
              if (!c.voiceOut) {
                const latest = events
                  .filter((e) => e.kind === "message.delta")
                  .slice(-1)[0];
                if (latest) spoken.current = latest.seq;
              } else stopSpeaking();
              c.setVoiceOut(!c.voiceOut);
            }}
          />
          {language}
          <Button
            title="🗺"
            label={t[52]}
            press={() => {
              setMapZone("");
              show("map");
            }}
          />
          <Button title="＋" label={t[0]} press={() => select("")} />
        </View>
        <Text style={[s.sub, { paddingHorizontal: 14 }]}>
          {c.online
            ? "● " + j(lang, "online")
            : t[28] + " · " + new Date(c.stamp).toLocaleString()}{" "}
          · {j(lang, c.secure ? "secure" : "local")}
        </Text>
        {error}
        {c.auth.role !== "citizen" ? (
          <ScrollView contentContainerStyle={s.pad}>
            <Text style={s.heading}>{j(lang, "queue")}</Text>
            <TextInput
              style={s.input}
              value={queue.search}
              onChangeText={queue.setSearch}
              placeholder={j(lang, "query")}
              accessibilityLabel={j(lang, "query")}
            />
            <View style={s.row}>
              {queue.tabs.map((tab) => (
                <Button
                  key={tab.key}
                  title={j(lang, tab.key) + " · " + tab.count}
                  primary={tab.key === queue.filter}
                  press={() => queue.setFilter(tab.key)}
                />
              ))}
            </View>
            {!queue.rows.length && (
              <Text style={s.body}>{j(lang, "none")}</Text>
            )}
            {queue.rows.map((r) => (
              <View key={r.ref} style={s.card}>
                <Text style={{ color: teal, fontWeight: "700" }}>
                  {statusLabel(r.state, lang)} · {talukaName(r.zone, lang)}
                </Text>
                <Text selectable style={s.sub}>
                  {r.ref} · {r.category}
                </Text>
                <Text style={s.body}>{r.description}</Text>
                <Text style={s.sub}>
                  {r.supporters ?? 1}{" "}
                  {j(lang, (r.supporters ?? 1) === 1 ? "report" : "reports")} ·{" "}
                  {j(lang, "priority")} {r.priority ?? j(lang, "pending")}
                </Text>
                {!["CLOSED", "RESOLVED"].includes(r.state) && (
                  <Text style={s.sub}>
                    {j(
                      lang,
                      Date.parse(r.deadline) < Date.now() ? "overdue" : "due",
                    )}{" "}
                    · {localDate(lang, r.deadline)}
                  </Text>
                )}
                {r.state === "REOPENED" && r.closure_alert && (
                  <Text>Closure rejected · {r.closure_alert}</Text>
                )}
                {r.state === "IN_PROGRESS" && <Estimate c={c} r={r} />}
                {r.state === "IN_PROGRESS" && (
                  <Button
                    title="Submit after photo for confirmation"
                    press={() =>
                      c.run(async () => {
                        const result = await Photos.launchImageLibraryAsync({
                          mediaTypes: ["images"],
                          quality: 0.82,
                        });
                        if (result.canceled) return;
                        const file = new File(result.assets[0].uri);
                        if (file.size > 5000000) throw Error("5 MB maximum");
                        await c.complete(r, await file.base64());
                      })
                    }
                  />
                )}
                <Text>
                  {r.reason} · {r.zone} · {r.last_action}
                </Text>
                <Passport c={c} r={r} lang={lang} />
                {r.duplicate && !r.incident && r.state === "HUMAN_REVIEW" && (
                  <Button
                    title={j(lang, "approveGroup")}
                    press={() => c.action(r, "link")}
                  />
                )}
                {["HUMAN_REVIEW", "ASSIGNED", "REOPENED"].includes(r.state) && (
                  <Button
                    title={j(lang, "start")}
                    press={() => c.action(r, "review")}
                  />
                )}
                <CaseThread c={c} t={t} lang={lang} r={r} role="staff" />
              </View>
            ))}
          </ScrollView>
        ) : (
          <>
            <FlatList
              key={ticket?.ref ?? c.chat}
              ref={list}
              contentContainerStyle={s.pad}
              data={
                ticket && !activity
                  ? []
                  : events.filter((e) => !e.kind.startsWith("node") || activity)
              }
              keyExtractor={(e) => String(e.seq)}
              onContentSizeChange={() =>
                !ticket &&
                c.chat &&
                list.current?.scrollToEnd({ animated: !reduced })
              }
              ListHeaderComponent={
                ticket ? (
                  <CaseReview c={c} lang={lang} r={ticket} />
                ) : !c.chat ? (
                  <View style={[s.pad, { paddingTop: 18 }]}>
                    <Orb active={c.busy || recording} />
                    <Text style={[s.heading, { textAlign: "center" }]}>
                      {welcome[lang]}
                    </Text>
                    {homeActions(
                      c,
                      lang,
                      (z) => {
                        setMapZone(z);
                        show("map");
                      },
                      select,
                    ).map((action) => (
                      <Button
                        key={action.kind}
                        title={action.title + " · " + action.detail}
                        disabled={
                          c.busy ||
                          (action.kind === "policy" && !!c.text.trim())
                        }
                        press={action.run}
                      />
                    ))}
                  </View>
                ) : null
              }
              renderItem={({ item: e }) =>
                e.kind === "region_status" ? (
                  <View style={s.card}>
                    <Text style={s.sub}>
                      {t[35]} · {t[58]}
                    </Text>
                    <Text style={{ fontWeight: "700", fontSize: 18 }}>
                      {talukaName(e.payload.zone ?? "", lang)}
                    </Text>
                    <Text style={s.sub}>
                      {e.payload.advisories?.length ?? 0} {t[45]} ·{" "}
                      {e.payload.verified_count ?? 0} {t[39]}
                    </Text>
                    {e.payload.eta && (
                      <Text style={s.sub}>
                        {t[59]}: {new Date(e.payload.eta).toLocaleString()}
                      </Text>
                    )}
                    <View style={s.row}>
                      <Button
                        primary
                        title={`${t[61]} · ${talukaName(e.payload.zone ?? "", lang)}`}
                        press={() => {
                          setMapZone(e.payload.zone ?? "");
                          show("map");
                        }}
                      />
                      <Button
                        title={t[50]}
                        press={() => reportZone(e.payload.zone ?? "")}
                      />
                    </View>
                  </View>
                ) : e.kind === "case.message" ? (
                  <Animated.View
                    entering={reduced ? undefined : FadeIn.duration(170)}
                    style={[
                      s.bubble,
                      e.payload.sender === "citizen"
                        ? { backgroundColor: "#ddf1eb", alignSelf: "flex-end" }
                        : { backgroundColor: "white" },
                    ]}
                  >
                    <Text selectable style={s.body}>
                      {e.payload.text}
                    </Text>
                  </Animated.View>
                ) : e.kind === "case.callback_request" ? (
                  <View style={s.card}>
                    <Text style={threadStyles.note}>
                      {tl.requestSent}: {e.payload.text}
                    </Text>
                  </View>
                ) : e.kind === "case.callback_shared" ? (
                  <View style={s.card}>
                    <Text style={threadStyles.note}>
                      {tl.contactShared} · {tl.expiry}
                    </Text>
                  </View>
                ) : e.kind === "case.callback_revoked" ? (
                  <View style={s.card}>
                    <Text style={threadStyles.note}>{tl.contactRevoked}</Text>
                  </View>
                ) : e.kind === "case.escalated" ? (
                  <View style={s.card}>
                    <Text style={threadStyles.note}>
                      {tl.escalated}: {e.payload.text}
                    </Text>
                  </View>
                ) : e.kind === "message.delta" ? (
                  <Animated.View
                    entering={reduced ? undefined : FadeIn.duration(170)}
                    style={[s.bubble, { backgroundColor: "white" }]}
                  >
                    <View style={s.row}>
                      <Text selectable style={[s.body, { flex: 1 }]}>
                        {e.payload.text}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={voiceLabel("speak", lang)}
                        hitSlop={10}
                        onPress={() =>
                          speakText(e.payload.text, e.payload.lang ?? lang)
                        }
                      >
                        <Text style={{ fontSize: 18 }}>🔊</Text>
                      </Pressable>
                    </View>
                  </Animated.View>
                ) : (
                  <Animated.View
                    entering={reduced ? undefined : FadeIn.duration(170)}
                    style={[
                      s.bubble,
                      e.kind === "message"
                        ? { backgroundColor: "#ddf1eb", alignSelf: "flex-end" }
                        : { backgroundColor: "white" },
                    ]}
                  >
                    <Text selectable style={s.body}>
                      {e.payload.text ||
                        e.payload.state ||
                        [e.payload.node, e.payload.kind ?? e.kind, e.payload.id]
                          .filter(Boolean)
                          .join(" · ")}
                    </Text>
                  </Animated.View>
                )
              }
              ListFooterComponent={
                <View style={{ gap: 10 }}>
                  {c.chat && (
                    <Button
                      title={t[17] + (activity ? " −" : " +")}
                      press={() => expand(!activity)}
                    />
                  )}
                  {pending && (
                    <View style={s.card}>
                      <Text selectable>
                        {t[14]} · {pending.status} · {pending.op.local}
                      </Text>
                      {pending.status === "conflict" && (
                        <Button
                          title={t[16]}
                          press={() => c.resolveConflict(c.chat)}
                        />
                      )}
                    </View>
                  )}
                  {!ticket && c.current?.version && !pending ? (
                    <View style={s.card}>
                      <Text>{c.current.draft.description}</Text>
                      <JoinReport c={c} lang={lang} />
                      <Text>{c.current.draft.entities?.join(" ")}</Text>
                      <Button
                        primary
                        title={c.isLocal ? t[18] : t[16]}
                        press={() => show("edit")}
                      />
                    </View>
                  ) : null}
                </View>
              }
            />
            {!ticket && (
              <>
                {c.audio && (
                  <Button
                    title="Transcribe saved audio"
                    press={() =>
                      c.run(async () => {
                        const file = new File(
                          Paths.cache,
                          randomUUID() + ".m4a",
                        );
                        try {
                          file.write(c.audio!.base64, { encoding: "base64" });
                          await c.voice(file);
                        } finally {
                          if (file.exists) file.delete();
                        }
                      })
                    }
                  />
                )}
                {recording && (
                  <View style={s.row}>
                    <View
                      style={{
                        height: 8,
                        width: Math.max(
                          4,
                          Math.min(140, (state.metering ?? -70) * 2 + 140),
                        ),
                        backgroundColor: teal,
                      }}
                    />
                    <Button
                      title={t[15]}
                      press={() => c.run(() => stop(true))}
                    />
                  </View>
                )}
                <View style={{ padding: 10, gap: 6 }}>
                  {snow && !reduced && <ComposerSnow />}
                  {!ticket &&
                    !pending &&
                    !!c.current?.draft?.missing?.length &&
                    chips.length > 0 && (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={s.row}
                        accessibilityLabel={voiceLabel("quickFill", lang)}
                      >
                        {chips.map((chip) => (
                          <Button
                            key={chip.field + chip.text}
                            title={chip.label}
                            disabled={c.busy}
                            press={() => void c.answerChip(chip)}
                          />
                        ))}
                      </ScrollView>
                    )}
                  <TextInput
                    multiline
                    style={[s.input, { maxHeight: 110 }]}
                    value={c.text}
                    onChangeText={c.type}
                    accessibilityLabel={t[9]}
                    placeholder={j(lang, "message")}
                  />
                  <View style={s.row}>
                    <Button
                      title="＋"
                      label={t[20]}
                      disabled={!c.online}
                      press={() => show("photo")}
                    />
                    <Button
                      label={recording ? t[29] : t[19]}
                      title={recording ? t[29] : j(lang, "voice")}
                      disabled={!c.online && !c.secure}
                      press={mic}
                    />
                    <View style={{ flex: 1 }} />
                    <Button
                      primary
                      disabled={!c.text.trim() || c.busy}
                      title={t[1]}
                      press={c.send}
                    />
                  </View>
                </View>
              </>
            )}
          </>
        )}
        {sheet === "edit" && c.current && (
          <Editor c={c} t={t} lang={lang} close={() => show(null)} />
        )}
        {sheet === "photo" && (
          <Sheet close={() => show(null)}>
            <Button title="Camera" press={() => c.run(() => photo(true))} />
            <Button title="Photos" press={() => c.run(() => photo(false))} />
          </Sheet>
        )}
        {sheet === "history" && (
          <Sheet close={() => show(null)}>
            <Text style={s.heading}>{t[12]}</Text>
            <Tracking lang={lang} c={c} />
            {c.history.map((h) => (
              <Button
                key={h.chat}
                title={
                  (c.pending.some((x) => x.op.local === h.chat)
                    ? t[14] + " · "
                    : "") + (h.draft.description || t[0])
                }
                press={() => select(h.chat)}
              />
            ))}
            <Button
              title={t[13]}
              press={() => {
                if (recording) void stop(true);
                show(null);
                stopSpeaking();
                c.logout();
              }}
            />
          </Sheet>
        )}
        {sheet === "map" && (
          <MapSheet
            c={c}
            t={t}
            lang={lang}
            initialZone={mapZone}
            close={() => show(null)}
            onAsk={askZone}
            onReport={reportZone}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Passport({ c, r, lang }: { c: Client; r: Ticket; lang: Locale }) {
  const { rows, toggle } = usePassport(c, r);
  const notes = reviewNotes(r, lang);
  return (
    <View style={{ gap: 10 }}>
      {!!notes && <Text style={s.body}>{notes}</Text>}
      <Button
        title={"Decision Passport " + (rows ? "−" : "+")}
        press={toggle}
      />
      {rows?.map((e) => (
        <Text selectable key={e.id} style={s.sub}>
          {passportText(e, lang)}
        </Text>
      ))}
    </View>
  );
}
