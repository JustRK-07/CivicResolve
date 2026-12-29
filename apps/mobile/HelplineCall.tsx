import { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Keyboard,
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
import Svg, { Path } from "react-native-svg";
import { talukaName, nandedTalukas, teal, type Locale } from "@civic/design";
import type { Client, Chat } from "@civic/contracts";
import { answer, initialCall, question, readback } from "./helpline";
import {
  finishCapture,
  startCapture,
  speakText,
  stopSpeaking,
  type Recorder,
} from "./voice";

const copy = {
  en: {
    call: "Call",
    end: "End Call",
    ring: "Ringing…",
    connected: "Connected",
    help: "Synthetic data only. For assisted calls, sign in as the person being helped. They own the report and decide closure.",
    owner: "Complaint owner",
    agree: "This account belongs to the person I’m helping.",
    reply: "Your answer",
    next: "Next",
    mic: "Tap to speak",
    stop: "Stop recording",
    keys: "Keypad",
    invalid: "Check your answer or choose an example.",
    fail: "Could not connect. Check your connection and try again.",
    voice: "Voice unavailable. Type or choose an answer.",
    consent:
      "Send this answer to the configured speech service for transcription? Use synthetic speech only. Audio is not saved in your chat.",
    cancel: "Cancel",
    listen: "Replay",
    wait: "Please wait…",
    edit: "Check the transcript, then tap Next.",
    rest: "Start over",
  },
  mr: {
    call: "कॉल करा",
    end: "कॉल बंद करा",
    ring: "रिंग वाजत आहे…",
    connected: "कॉल जोडला",
    help: "फक्त काल्पनिक माहिती वापरा. मदत घेत असलेल्या व्यक्तीच्याच खात्यातून कॉल करा. तक्रार बंद करण्याचा निर्णय त्यांचाच आहे.",
    owner: "तक्रारदाराचे खाते",
    agree: "हे खाते मी ज्यांना मदत करत आहे त्यांचे आहे.",
    reply: "तुमचे उत्तर",
    next: "पुढे",
    mic: "बोलण्यासाठी दाबा",
    stop: "रेकॉर्डिंग थांबवा",
    keys: "कीपॅड",
    invalid: "उत्तर तपासा किंवा उदाहरण निवडा.",
    fail: "जोडणी तपासा आणि पुन्हा प्रयत्न करा.",
    voice: "आवाज उपलब्ध नाही. उत्तर लिहा किंवा निवडा.",
    consent:
      "या उत्तराचे लिखाण करण्यासाठी ते आवाज सेवेकडे पाठवायचे का? काल्पनिक माहिती वापरा. ध्वनी चॅटमध्ये साठवला जात नाही.",
    cancel: "रद्द करा",
    listen: "पुन्हा ऐका",
    wait: "कृपया थांबा…",
    edit: "लिखाण तपासा आणि पुढे दाबा.",
    rest: "पुन्हा सुरू करा",
  },
  hi: {
    call: "कॉल करें",
    end: "कॉल समाप्त करें",
    ring: "घंटी बज रही है…",
    connected: "कॉल जुड़ गई",
    help: "केवल काल्पनिक जानकारी दें। मदद पाने वाले व्यक्ति के खाते से कॉल करें। शिकायत बंद करने का निर्णय उन्हीं का है।",
    owner: "शिकायतकर्ता का खाता",
    agree: "यह खाता उसी व्यक्ति का है जिसकी मैं मदद कर रहा हूँ।",
    reply: "आपका जवाब",
    next: "आगे",
    mic: "बोलने के लिए दबाएँ",
    stop: "रिकॉर्डिंग रोकें",
    keys: "कीपैड",
    invalid: "जवाब जाँचें या उदाहरण चुनें।",
    fail: "कनेक्शन जाँचें और फिर प्रयास करें।",
    voice: "आवाज उपलब्ध नहीं है। उत्तर लिखें या चुनें।",
    consent:
      "लिखने के लिए यह जवाब वॉइस सेवा को भेजें? केवल काल्पनिक जानकारी दें। ऑडियो चैट में नहीं रखा जाता।",
    cancel: "रद्द करें",
    listen: "फिर सुनें",
    wait: "कृपया रुकें…",
    edit: "लिखा हुआ जवाब जाँचें और आगे दबाएँ।",
    rest: "दोबारा शुरू करें",
  },
};

type Props = {
  c: Client;
  lang: Locale;
  recorder: Recorder;
  close: () => void;
  review: (lang: Locale) => void;
};
function Action({
  title,
  press,
  primary = false,
  disabled = false,
}: {
  title: string;
  press: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        s.action,
        primary && s.primary,
        { opacity: disabled ? 0.48 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[s.label, primary && s.white]}>{title}</Text>
    </Pressable>
  );
}
export function HelplineCall({ c, lang, recorder, close, review }: Props) {
  const [phase, setPhase] = useState<"idle" | "ring" | "connected">("idle");
  const [seconds, tick] = useState(0);
  const [state, set] = useState(() => initialCall(lang));
  const [input, type] = useState("");
  const [warning, warn] = useState("");
  const [keypad, keys] = useState(false);
  const [accepted, accept] = useState(false);
  const [spoken, caption] = useState("");
  const [recording, record] = useState(false);
  const [busy, wait] = useState(false);
  const [safe, preview] = useState({ problem: "", locality: "" });
  const active = useRef(true),
    capturing = useRef(false),
    processing = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consent = useRef(false);
  const t = copy[state.lang],
    q = question(state);
  const prompt =
    (state.step === "summary"
      ? readback({ ...state, ...safe }, talukaName(state.zone, state.lang)) +
        ". "
      : "") + q.text;
  const needsOwner = state.step === "name" && !accepted;
  const blocked = busy || recording || needsOwner;
  const account = c.auth?.account ?? "";
  function cleanup() {
    active.current = false;
    stopSpeaking();
    if (timer.current) clearTimeout(timer.current);
    if (capturing.current) {
      capturing.current = false;
      void finishCapture(recorder).catch(() => {});
    }
  }
  function end() {
    cleanup();
    close();
  }
  useEffect(() => {
    active.current = true;
    stopSpeaking();
    const sub = AppState.addEventListener("change", (mode) => {
      if (mode !== "active") {
        stopSpeaking();
        if (capturing.current) end();
      }
    });
    return () => {
      sub.remove();
      cleanup();
    };
  }, []);
  useEffect(() => {
    if (phase === "ring") {
      const ring = setTimeout(() => setPhase("connected"), 2000);
      return () => clearTimeout(ring);
    }
    if (phase === "connected") {
      const at = Date.now();
      const clock = setInterval(
        () => tick(Math.floor((Date.now() - at) / 1000)),
        1000,
      );
      return () => clearInterval(clock);
    }
  }, [phase]);
  function replay() {
    void speakText(prompt, state.lang, true);
  }
  useEffect(() => {
    if (phase === "connected") replay();
  }, [phase, prompt, state.lang]);
  function lock(value: boolean) {
    processing.current = value;
    wait(value);
  }
  async function submit(value: string) {
    if (blocked || processing.current || !active.current) return;
    const next = answer(state, value, nandedTalukas);
    if (!next) {
      warn(t.invalid);
      return;
    }
    Keyboard.dismiss();
    stopSpeaking();
    warn("");
    keys(false);
    lock(true);
    try {
      if (next === "review") {
        const entry = await c.request<Chat>("helpline/draft", {
          lang: state.lang,
          problem: state.problem,
          locality: state.locality,
          zone: state.zone,
          affected: state.affected,
          urgency: state.urgency,
          role: state.role,
          on_behalf_of: state.name,
          owner_account: account,
          read_back: true,
        });
        if (!active.current) return;
        cleanup();
        c.openCallDraft(entry);
        review(state.lang);
        return;
      }
      if (next.step === "summary") {
        const text = await c.request<{ problem: string; locality: string }>(
          "helpline/preview",
          { problem: next.problem, locality: next.locality },
        );
        if (!active.current) return;
        preview(text);
      }
      caption(value);
      type("");
      set(next);
    } catch {
      if (active.current) warn(t.fail);
    } finally {
      if (active.current) lock(false);
    }
  }
  async function finish() {
    if (!capturing.current) return;
    capturing.current = false;
    if (timer.current) clearTimeout(timer.current);
    lock(true);
    record(false);
    try {
      await finishCapture(recorder, async (file) => {
        if (!active.current) return;
        const heard = await c.transcribeAnswer(
          file,
          state.step === "language" ? undefined : state.lang,
          state.step === "problem",
        );
        if (!active.current) return;
        const text = heard.transcript.trim();
        type(text);
        warn(text ? t.edit : t.voice);
      });
    } catch {
      if (active.current) warn(t.voice);
    } finally {
      if (active.current) lock(false);
    }
  }
  async function begin() {
    if (processing.current || !active.current) return;
    lock(true);
    stopSpeaking();
    warn("");
    keys(false);
    try {
      await startCapture(recorder, 30);
      if (!active.current) {
        await finishCapture(recorder);
        return;
      }
      capturing.current = true;
      record(true);
      timer.current = setTimeout(() => void finish(), 28000);
    } catch {
      if (active.current) warn(t.voice);
    } finally {
      if (active.current) lock(false);
    }
  }
  function mic() {
    if (recording) {
      void finish();
      return;
    }
    if (!c.online) {
      warn(t.voice);
      return;
    }
    if (consent.current) {
      void begin();
      return;
    }
    stopSpeaking();
    Alert.alert(t.mic, t.consent, [
      { text: t.cancel },
      {
        text: t.mic,
        onPress: () => {
          consent.current = true;
          void begin();
        },
      },
    ]);
  }
  const duration = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <Modal visible animationType="slide" onRequestClose={end}>
      <SafeAreaView style={s.page}>
        <View style={s.top}>
          <Text style={s.title}>Helpline Call (Demo)</Text>
          <Text style={s.banner}>Simulation - no real call is made</Text>
        </View>
        <KeyboardAvoidingView
          style={s.fill}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
          >
            <View style={s.center}>
              {phase !== "connected" && (
                <View style={s.phone}>
                  <Svg width={39} height={39} viewBox="0 0 24 24">
                    <Path
                      fill="none"
                      stroke={teal}
                      strokeWidth={1.8}
                      d="M6 3H4Q2 3 3 8Q6 19 17 21Q21 22 21 19V16L16 14L14 16Q10 14 8 10L10 8L8 3Z"
                    />
                  </Svg>
                </View>
              )}
              <Text style={s.number}>1800-000-1234 (demo only)</Text>
              {phase !== "idle" && (
                <Text style={s.status}>
                  {phase === "ring"
                    ? "◌  " + t.ring
                    : "●  " + t.connected + "  ·  " + duration}
                </Text>
              )}
              <Text style={s.muted}>
                {t.owner} · {account}
              </Text>
            </View>
            {phase === "idle" ? (
              <>
                <Text style={s.info}>{t.help}</Text>
                <Action title={t.call} primary press={() => setPhase("ring")} />
              </>
            ) : (
              phase === "connected" && (
                <>
                  <View style={s.card}>
                    <View style={s.row}>
                      <Text style={[s.label, s.fill]}>CivicResolve</Text>
                      <Action
                        title={t.listen}
                        disabled={busy || recording}
                        press={replay}
                      />
                    </View>
                    <Text accessibilityLiveRegion="polite" style={s.prompt}>
                      {prompt}
                    </Text>
                    {!!spoken && state.step !== "summary" && (
                      <Text numberOfLines={2} style={s.muted}>
                        {t.reply} · {spoken}
                      </Text>
                    )}
                  </View>
                  {state.step === "name" && (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: accepted }}
                      onPress={() => accept(!accepted)}
                      style={s.action}
                    >
                      <Text style={s.label}>
                        {accepted ? "☑ " : "☐ "}
                        {t.agree} ({account})
                      </Text>
                    </Pressable>
                  )}
                  <View style={s.row}>
                    {q.chips.map((value, i) => (
                      <Action
                        key={value}
                        disabled={blocked}
                        title={(q.choice ? i + 1 + " · " : "") + value}
                        press={() => void submit(value)}
                      />
                    ))}
                  </View>
                  <View style={s.row}>
                    <TextInput
                      style={s.input}
                      editable={!busy && !recording}
                      accessibilityLabel={t.reply}
                      placeholder={t.reply}
                      value={input}
                      onChangeText={(v) => {
                        type(v);
                        warn("");
                      }}
                      onSubmitEditing={() => void submit(input)}
                      maxLength={1500}
                    />
                    <Action
                      primary
                      disabled={!input.trim() || blocked}
                      title={t.next}
                      press={() => void submit(input)}
                    />
                  </View>
                  {(!!warning || busy) && (
                    <Text accessibilityLiveRegion="polite" style={s.info}>
                      {busy ? t.wait : warning}
                    </Text>
                  )}
                  {keypad && (
                    <View style={s.keys}>
                      {[
                        "1",
                        "2",
                        "3",
                        "4",
                        "5",
                        "6",
                        "7",
                        "8",
                        "9",
                        "*",
                        "0",
                        "#",
                      ].map((d) => (
                        <Pressable
                          key={d}
                          disabled={blocked}
                          accessibilityRole="button"
                          style={s.key}
                          onPress={() => {
                            if (d === "*") type(input.slice(0, -1));
                            else if (d === "#") void submit(input);
                            else if (q.choice) void submit(d);
                            else type((input + d).slice(0, 1500));
                          }}
                        >
                          <Text style={s.number}>{d}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                  <Action
                    disabled={recording || busy}
                    title={t.rest}
                    press={() => {
                      set(initialCall(state.lang));
                      caption("");
                      warn("");
                      type("");
                      accept(false);
                      keys(false);
                    }}
                  />
                </>
              )
            )}
          </ScrollView>
          {phase !== "idle" && (
            <View style={s.footer}>
              {phase === "connected" && (
                <View style={s.controls}>
                  <Pressable
                    disabled={busy || needsOwner}
                    accessibilityRole="button"
                    accessibilityLabel={recording ? t.stop : t.mic}
                    onPress={mic}
                    style={[
                      s.mic,
                      recording && s.end,
                      (busy || needsOwner) && { opacity: 0.45 },
                    ]}
                  >
                    <Svg width={34} height={34} viewBox="0 0 24 24">
                      <Path
                        d={
                          recording
                            ? "M6 6H18V18H6Z"
                            : "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6"
                        }
                        stroke="white"
                        fill={recording ? "white" : "none"}
                        strokeWidth={1.8}
                      />
                    </Svg>
                  </Pressable>
                  <Text style={[s.label, s.fill]}>
                    {recording ? t.stop : t.mic}
                  </Text>
                  <Action
                    disabled={busy || recording}
                    title={t.keys}
                    primary={keypad}
                    press={() => {
                      Keyboard.dismiss();
                      keys(!keypad);
                    }}
                  />
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={end}
                style={[s.action, s.end]}
              >
                <Text style={[s.label, s.white]}>{t.end}</Text>
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f8faf7" },
  fill: { flex: 1 },
  top: { padding: 14, gap: 10, backgroundColor: "white" },
  title: {
    fontWeight: "700",
    fontSize: 21,
    color: "#103f42",
    textAlign: "center",
  },
  banner: {
    textAlign: "center",
    backgroundColor: "#fff0d8",
    color: "#78420e",
    padding: 8,
    fontWeight: "600",
    borderRadius: 10,
  },
  content: { flexGrow: 1, padding: 16, gap: 12 },
  center: { alignItems: "center", gap: 5 },
  phone: {
    padding: 22,
    borderRadius: 60,
    backgroundColor: "#ddf1eb",
    marginVertical: 22,
  },
  number: {
    fontSize: 18,
    fontWeight: "700",
    color: "#153c3c",
    textAlign: "center",
  },
  status: {
    fontSize: 16,
    fontWeight: "600",
    color: teal,
    fontVariant: ["tabular-nums"],
  },
  muted: { color: "#526765", fontSize: 14, lineHeight: 20 },
  info: { color: "#344e4a", fontSize: 16, lineHeight: 23 },
  card: {
    borderRadius: 20,
    backgroundColor: "white",
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: "#dce8e5",
  },
  prompt: { fontWeight: "600", fontSize: 19, lineHeight: 28, color: "#143735" },
  row: { flexDirection: "row", alignItems: "center", gap: 7, flexWrap: "wrap" },
  input: {
    flex: 1,
    minWidth: 110,
    minHeight: 48,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "white",
    borderColor: "#adcbc6",
    borderWidth: 1,
    color: "#163738",
  },
  action: {
    minHeight: 46,
    maxWidth: "100%",
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderRadius: 14,
    justifyContent: "center",
    backgroundColor: "#e0eeeb",
  },
  primary: { backgroundColor: teal },
  label: { fontSize: 15, fontWeight: "600", color: "#114c46" },
  white: { color: "white", textAlign: "center" },
  keys: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 6,
  },
  key: {
    width: "31%",
    alignItems: "center",
    padding: 10,
    borderRadius: 12,
    backgroundColor: "white",
    minHeight: 46,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
    backgroundColor: "white",
    borderTopWidth: 1,
    borderColor: "#dce8e5",
  },
  controls: { flexDirection: "row", alignItems: "center", gap: 12 },
  mic: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: teal,
    alignItems: "center",
    justifyContent: "center",
  },
  end: { backgroundColor: "#b12a35" },
});
