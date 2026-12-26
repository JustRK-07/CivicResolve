import type { Vault } from "@civic/contracts";
declare global {
  interface Window {
    vault: Vault;
  }
}
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { labels, welcome } from "@civic/design";
import { useChat } from "@civic/contracts";
function App() {
  const c = useChat(
      "http://127.0.0.1:8741",
      () => crypto.randomUUID(),
      window.vault,
    ),
    [a, set] = useState("citizen"),
    [p, password] = useState(""),
    [rec, record] = useState<MediaRecorder>();
  const t = labels.en;
  async function mic() {
    if (rec) {
      rec.stop();
      record(undefined);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const m = new MediaRecorder(stream);
    m.ondataavailable = (e) =>
      void c.voice(new Blob([e.data], { type: "audio/webm" }));
    m.onstop = () => stream.getTracks().forEach((t) => t.stop());
    m.start();
    record(m);
  }
  return (
    <main>
      {c.error}
      {!c.auth ? (
        <>
          <input value={a} onChange={(e) => set(e.target.value)} />
          <input type="password" onChange={(e) => password(e.target.value)} />
          <button onClick={() => c.signin(a, p)}>{t[4]}</button>
        </>
      ) : (
        <>
          {c.history.map((h) => (
            <button key={h.chat} onClick={() => c.select(h.chat)}>
              {h.draft.description}
            </button>
          ))}
          <h1>{welcome.en}</h1>
          {c.events
            .filter((e) => e.chat === c.chat)
            .map((e) => (
              <p key={e.seq}>{e.payload.text || e.payload.ref || e.kind}</p>
            ))}
          {c.current && !c.ticket && (
            <>
              <p>{JSON.stringify(c.current.draft)}</p>
              <button onClick={c.confirm}>{t[3]}</button>
            </>
          )}
          <input value={c.text} onChange={(e) => c.type(e.target.value)} />
          <button onClick={c.send}>{t[1]}</button>
          <button onClick={() => c.run(mic)}>{rec ? t[29] : t[19]}</button>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
