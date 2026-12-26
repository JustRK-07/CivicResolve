import { vault } from "../app-storage";
import { Text, ScrollView, TextInput, Button } from "react-native";
import { useState } from "react";
import { labels, welcome } from "@civic/design";
import { useChat } from "@civic/contracts";
import { randomUUID } from "expo-crypto";
import {
  useAudioRecorder,
  RecordingPresets,
  AudioModule,
  setAudioModeAsync,
} from "expo-audio";
import { File } from "expo-file-system";
export default function Home() {
  const c = useChat(
      process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:8741",
      randomUUID,
      vault,
    ),
    [a, set] = useState("citizen"),
    [p, password] = useState(""),
    [recording, record] = useState(false);
  const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const t = labels.mr;
  async function mic() {
    if (recording) {
      await rec.stop();
      record(false);
      if (rec.uri) await c.voice(new File(rec.uri));
      return;
    }
    if (!(await AudioModule.requestRecordingPermissionsAsync()).granted)
      throw Error(t[27]);
    await setAudioModeAsync({ allowsRecording: true });
    await rec.prepareToRecordAsync();
    rec.record();
    record(true);
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 36 }}>
      <Text>{c.error}</Text>
      {!c.auth ? (
        <>
          <TextInput value={a} onChangeText={set} />
          <TextInput secureTextEntry onChangeText={password} />
          <Button onPress={() => c.signin(a, p)} title={t[4]} />
        </>
      ) : (
        <>
          {c.history.map((h) => (
            <Button
              key={h.chat}
              onPress={() => c.select(h.chat)}
              title={h.draft.description || t[0]}
            />
          ))}
          <Text>{welcome.mr}</Text>
          {c.events
            .filter((e) => e.chat === c.chat)
            .map((e) => (
              <Text key={e.seq}>
                {e.payload.text || e.payload.ref || e.kind}
              </Text>
            ))}
          {c.current && !c.ticket && (
            <>
              <Text>{JSON.stringify(c.current.draft)}</Text>
              <Button onPress={c.confirm} title={t[3]} />
            </>
          )}
          <TextInput value={c.text} onChangeText={c.type} />
          <Button onPress={c.send} title={t[1]} />
          <Button
            onPress={() => c.run(mic)}
            title={recording ? t[29] : t[19]}
          />
        </>
      )}
    </ScrollView>
  );
}
