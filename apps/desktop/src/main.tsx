import { statusLabel } from "@civic/design";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { labels, Locale, welcome } from "@civic/design";
import { Client, fields, useChat, Vault, Ticket } from "@civic/contracts";
import {
  Activity,
  ArrowUp,
  ArrowRight,
  Check,
  Copy,
  Droplets,
  Globe2,
  ImagePlus,
  LogOut,
  Mic,
  Moon,
  PanelLeft,
  Plus,
  Search,
  ShieldCheck,
  Square,
  Sun,
  TriangleAlert,
  X,
  MessagesSquare,
  Waypoints,
  FileCheck2,
} from "lucide-react";
import "./style.css";
declare global {
  interface Window {
    vault: Vault;
  }
}
const uuid = () => crypto.randomUUID();
function Brand() {
  return (
    <strong className="brand">
      <span>
        <MessagesSquare size={20} />
      </span>
      CivicResolve
    </strong>
  );
}
function Orb({ active = false }) {
  return (
    <div className={"orb " + (active ? "active" : "")}>
      <i />
      <i />
      <i />
    </div>
  );
}
function DraftCard({ c, t }: { c: Client; t: string[] }) {
  const h = c.current!;
  const [d, set] = useState(fields(h.draft));
  const dirty = JSON.stringify(fields(h.draft)) !== JSON.stringify(d);
  const pending = c.pending.find((p) => p.op.local === h.chat);
  const items = c.catalog?.items ?? [];
  if (pending)
    return (
      <article>
        {t[14]} · {pending.status}
        <p>{pending.op.local}</p>
        {pending.status === "conflict" && (
          <button onClick={() => c.resolveConflict(h.chat)}>{t[16]}</button>
        )}
      </article>
    );
  const valid =
    d.description.trim().length >= 2 &&
    items.some((i) => i.code === d.category && i.zone === d.zone) &&
    !!d.affected &&
    d.urgency !== "unknown";
  return (
    <article>
      <h3>
        <FileCheck2 />
        {c.isLocal ? t[18] : t[16]} · v{h.version}
      </h3>
      <label>
        {t[9]}
        <textarea
          value={d.description}
          onChange={(e) => set({ ...d, description: e.target.value })}
        />
      </label>
      <div className="grid2">
        <label>
          {t[6]}
          <select
            value={d.category}
            onChange={(e) => set({ ...d, category: e.target.value })}
          >
            <option value="">—</option>
            {Array.from(
              new Map(items.map((i) => [i.code, i.label])),
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          {t[5]}
          <select
            value={d.zone}
            onChange={(e) => set({ ...d, zone: e.target.value })}
          >
            <option value="">—</option>
            {Array.from(new Set(items.map((i) => i.zone)), (k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          {t[7]}
          <select
            value={d.urgency}
            onChange={(e) => set({ ...d, urgency: e.target.value })}
          >
            {["unknown", "normal", "high", "low"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {t[8]}
          <input
            type="number"
            min="1"
            value={d.affected || ""}
            onChange={(e) =>
              set({ ...d, affected: Number(e.target.value) || null })
            }
          />
        </label>
      </div>
      <small>
        <ShieldCheck />
        {c.isLocal
          ? "Local · " + h.chat
          : t[26] + " " + (h.draft.entities ?? []).join(" ")}
      </small>
      <button
        className="primary"
        disabled={!valid || c.busy}
        onClick={() =>
          dirty || h.pack !== c.catalog?.pack ? c.save(d) : c.confirm()
        }
      >
        {dirty || h.pack !== c.catalog?.pack ? t[2] : t[3]} <ArrowRight />
      </button>
    </article>
  );
}
function Receipt({
  c,
  t,
  r,
  lang,
}: {
  lang: Locale;
  c: Client;
  t: string[];
  r: Ticket;
}) {
  const [copied, copy] = useState(false);
  const item = c.catalog?.items.find(
    (i) => i.zone === r.zone && i.code === r.category,
  );
  return (
    <article>
      <small>
        {statusLabel(r.state, lang)} · {r.zone} · {r.category}
      </small>
      <h3>
        {r.ref}
        <button
          aria-label="Copy"
          onClick={async () => {
            await navigator.clipboard.writeText(r.ref);
            copy(true);
          }}
        >
          {copied ? <Check /> : <Copy />}
        </button>
      </h3>
      <p>
        {item?.label} · {item?.department}
      </p>
      <p>Demo SLA · {new Date(r.deadline).toLocaleString()}</p>
      {c.events
        .filter(
          (e) =>
            e.chat === r.chat &&
            ["receipt", "confirmation", "status"].includes(e.kind),
        )
        .map((e) => (
          <details key={e.seq}>
            <summary>
              {e.payload.kind ?? e.payload.state} ·{" "}
              {new Date(e.at).toLocaleTimeString()}
            </summary>
            {e.payload.id ?? e.trace}
          </details>
        ))}
      {r.state === "RESOLVED" && (
        <div className="row">
          <button
            onClick={() => confirm(t[10] + "?") && c.action(r, "dispute")}
          >
            {t[10]}
          </button>
          <button
            className="primary"
            onClick={() => c.action(r, "confirm-resolution")}
          >
            {t[11]}
          </button>
        </div>
      )}
    </article>
  );
}
function Correction({ c, r }: { c: Client; r: Ticket }) {
  const [code, set] = useState("");
  if (r.restricted) return null;
  return (
    <details>
      <summary>Suggest a training correction</summary>
      <select
        aria-label="Correct category"
        value={code}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">Select category</option>
        {c.catalog?.items
          .filter((i) => i.zone === r.zone && i.code !== r.category)
          .map((i) => (
            <option key={i.code} value={i.code}>
              {i.label}
            </option>
          ))}
      </select>
      <button
        disabled={!code}
        onClick={() => {
          if (
            confirm(
              "Allow this redacted synthetic example to enter the supervisor review dataset?",
            )
          )
            void c.run(async () => {
              await c.request("officer/" + r.ref + "/correction", {
                category: code,
                consent: true,
                version: r.version,
                operation: uuid(),
                confirm: true,
              });
              set("");
              await c.refresh();
            });
        }}
      >
        Save suggestion
      </button>
    </details>
  );
}
function Staff({ c }: { c: Client }) {
  const [alerts, show] = useState<{ kind: string; ref: string }[]>([]),
    [groups, group] = useState<
      { category: string; zone: string; incidents: number }[]
    >([]);
  useEffect(() => {
    if (c.auth?.role === "supervisor")
      void c.run(async () => {
        show(await c.request("supervisor/sla"));
        group(await c.request("supervisor/incidents"));
      });
  }, [c.cases]);
  return (
    <div className="scroll">
      <div className="content">
        <h2>Review queue</h2>
        {groups.map((r) => (
          <p key={r.category}>
            {r.zone} · {r.category} · {r.incidents} incidents
          </p>
        ))}
        {!c.cases.length && <p>No cases in scope</p>}
        {c.cases.map((r) => (
          <article key={r.ref}>
            <small>
              {r.ref} · {r.zone} · {r.category} · {r.state}
            </small>
            <h3>{r.description}</h3>
            <p>
              {r.reason} · Rule match {r.confidence} · {r.sentiment} ·{" "}
              {r.last_action}
            </p>
            {alerts
              .filter((a) => a.ref === r.ref)
              .map((a) => (
                <button
                  key={a.kind}
                  onClick={() =>
                    c.run(async () => {
                      await c.request("supervisor/" + r.ref + "/acknowledge", {
                        version: r.version,
                        confirm: true,
                        operation: uuid(),
                      });
                      await c.refresh();
                    })
                  }
                >
                  {a.kind} · Acknowledge latest
                </button>
              ))}
            <details>
              <summary>Evidence & trace</summary>
              {r.trace}
              <p>{r.evidence?.join(" · ")}</p>
              <Evidence c={c} r={r} />
            </details>
            <Correction c={c} r={r} />
            {r.duplicate && !r.incident && r.state === "HUMAN_REVIEW" && (
              <button onClick={() => c.action(r, "link")}>
                Confirm group · {r.duplicate.score}
              </button>
            )}
            {["HUMAN_REVIEW", "ASSIGNED", "REOPENED"].includes(r.state) && (
              <button className="primary" onClick={() => c.action(r, "review")}>
                Start review
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
function Evidence({ c, r }: { c: Client; r: Ticket }) {
  const [photos, set] = useState<{ id: string; jpeg: string }[]>();
  return photos ? (
    photos.length ? (
      photos.map((p) => (
        <img
          key={p.id}
          src={"data:image/jpeg;base64," + p.jpeg}
          alt="Unverified evidence"
        />
      ))
    ) : (
      "No photos"
    )
  ) : (
    <button
      onClick={() =>
        c.run(async () =>
          set(await c.request("officer/" + r.ref + "/evidence")),
        )
      }
    >
      View unverified photos
    </button>
  );
}
function Composer({ c, t }: { c: Client; t: string[] }) {
  const [rec, set] = useState<MediaRecorder>(),
    [level, meter] = useState(0),
    [photo, preview] = useState<File>(),
    [url, src] = useState("");
  const cancel = useRef(false);
  useEffect(() => {
    if (!photo) return;
    const u = URL.createObjectURL(photo);
    src(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);
  useEffect(
    () => () => {
      if (rec?.state === "recording") {
        cancel.current = true;
        rec.stop();
      }
    },
    [rec],
  );
  async function mic() {
    if (rec) {
      rec.stop();
      return;
    }
    if (!confirm(t[19] + " · 60s?")) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = new AudioContext(),
      analyser = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(analyser);
    const m = new MediaRecorder(stream, { mimeType: "audio/webm" });
    const buffer = new Uint8Array(analyser.frequencyBinCount);
    const check = setInterval(() => {
      analyser.getByteFrequencyData(buffer);
      meter(Math.max(...buffer));
    }, 100);
    const stop = setTimeout(() => {
      if (m.state === "recording") m.stop();
    }, 59000);
    cancel.current = false;
    m.ondataavailable = async (e) => {
      if (cancel.current) return;
      if (c.online)
        await c.voice(new File([e.data], "audio.webm", { type: "audio/webm" }));
      else if (c.secure && confirm("Save protected audio for later?")) {
        const reader = new FileReader();
        reader.onload = () =>
          c.storeAudio({
            base64: String(reader.result).split(",")[1],
            mime: "audio/webm",
          });
        reader.readAsDataURL(e.data);
      } else c.fail(t[27]);
    };
    m.onstop = () => {
      clearTimeout(stop);
      clearInterval(check);
      stream.getTracks().forEach((s) => s.stop());
      void ctx.close();
      set(undefined);
    };
    m.start();
    set(m);
  }
  async function attach() {
    if (!photo) return;
    if (photo.size > 5000000) throw Error("5 MB maximum");
    const bytes = await photo.arrayBuffer();
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    const raw = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(photo);
    });
    await c.upload(raw, hash, photo.type, photo.size);
    preview(undefined);
  }
  return (
    <footer>
      <div className="composer">
        {photo && (
          <div className="row">
            <img width="90" src={url} />
            <button onClick={() => c.run(attach)}>{t[20]}</button>
            <button onClick={() => preview(undefined)}>{t[15]}</button>
          </div>
        )}
        {c.audio && (
          <button
            onClick={() =>
              c.voice(
                new File(
                  [
                    Uint8Array.from(atob(c.audio!.base64), (x) =>
                      x.charCodeAt(0),
                    ),
                  ],
                  "voice.webm",
                  { type: c.audio!.mime },
                ),
              )
            }
          >
            Transcribe saved recording
          </button>
        )}
        <textarea
          id="composer"
          aria-label={t[9]}
          placeholder={t[9] + " CivicResolve…"}
          value={c.text}
          onChange={(e) => c.type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              if (c.text.trim() && !c.busy) void c.send();
            }
          }}
        />
        <div className="row">
          <button
            aria-label={t[20]}
            disabled={!c.online}
            onClick={() => document.getElementById("file")?.click()}
          >
            <ImagePlus />
          </button>
          <input
            hidden
            id="file"
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => {
              preview(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <small>{c.secure ? "Encrypted cache" : "Memory only"}</small>
          <div className="grow" />
          {rec && (
            <>
              <meter max={255} value={level} />
              <button
                onClick={() => {
                  cancel.current = true;
                  rec.stop();
                }}
              >
                {t[15]}
              </button>
            </>
          )}
          <button aria-label={t[19]} onClick={() => c.run(mic)}>
            {rec ? <Square /> : <Mic />}
          </button>
          <button
            className="primary send"
            aria-label={t[1]}
            disabled={!c.text.trim() || c.busy}
            onClick={c.send}
          >
            <ArrowUp />
          </button>
        </div>
      </div>
      <small className="note">
        Demo ·{" "}
        {c.online
          ? "Local rules · Check details before submitting"
          : t[18] + " · " + new Date(c.stamp).toLocaleString()}
      </small>
    </footer>
  );
}
function App() {
  const c = useChat("http://127.0.0.1:8741", uuid, window.vault);
  const [a, set] = useState("citizen"),
    [p, password] = useState(""),
    [lang, locale] = useState<Locale>("en"),
    [dark, theme] = useState(false),
    [rail, toggle] = useState(innerWidth > 850),
    [panel, inspect] = useState(false),
    [palette, open] = useState(false),
    [q, query] = useState(""),
    [reduce, reduceMotion] = useState(false);
  const t = labels[lang],
    events = c.events.filter((e) => e.chat === c.chat),
    staff = c.auth?.role !== "citizen";
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [c.chat, events.length, c.current?.version]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    function resize() {
      if (innerWidth <= 850) toggle(false);
    }
    window.addEventListener("resize", resize);
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") open(false);
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        open(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "j")
        document.getElementById("composer")?.focus();
    }
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", resize);
    };
  }, []);
  function choose(id: string) {
    c.select(id);
    c.type("");
    open(false);
    if (innerWidth < 850) toggle(false);
  }
  const settings = (
    <div className="row">
      <Globe2 />
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => locale(e.target.value as Locale)}
      >
        <option value="en">English</option>
        <option value="mr">मराठी</option>
        <option value="hi">हिन्दी</option>
      </select>
      <button aria-label="Theme" onClick={() => theme(!dark)}>
        {dark ? <Sun /> : <Moon />}
      </button>
    </div>
  );
  const list = c.history
    .filter(
      (h) => h.draft.description?.toLowerCase().includes(q.toLowerCase()) || !q,
    )
    .map((h) => (
      <button
        className={"history " + (h.chat === c.chat ? "selected" : "")}
        key={h.chat}
        onClick={() => choose(h.chat)}
      >
        {h.draft.description || t[0]}
      </button>
    ));
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <div
        className={"shell " + (dark ? "dark " : "") + (reduce ? "still" : "")}
      >
        {!c.auth ? (
          <div className="login">
            <section className="art">
              <Brand />
              <div className="land">
                <Orb active />
                <h1>{welcome[lang]}</h1>
                <p>मराठी　 /　 हिन्दी　 /　 English</p>
              </div>
              <small>NANDED · CIVIC SERVICES</small>
            </section>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void c.signin(a, p);
                password("");
              }}
            >
              {settings}
              <h2>{t[4]}</h2>
              <label>
                {t[22]}
                <input value={a} onChange={(e) => set(e.target.value)} />
              </label>
              <label>
                {t[21]}
                <input
                  type="password"
                  value={p}
                  onChange={(e) => password(e.target.value)}
                />
              </label>
              <button className="primary" disabled={c.busy}>
                {t[4]}
                <ArrowRight />
              </button>
              <small>
                <ShieldCheck />
                HackFusion · Synthetic demo
              </small>
              <p role="alert">{c.error}</p>
            </form>
          </div>
        ) : (
          <>
            {rail && (
              <aside>
                <div className="row">
                  <Brand />
                  <button className="mobile" onClick={() => toggle(false)}>
                    <X />
                  </button>
                </div>
                {!staff && (
                  <>
                    <button className="primary" onClick={() => choose("")}>
                      <Plus />
                      {t[0]}
                    </button>
                    <button onClick={() => open(true)}>
                      <Search />
                      {t[23]}
                      <kbd>Ctrl K</kbd>
                    </button>
                    <small>{t[12]}</small>
                    <div className="grow scroll">{list}</div>
                  </>
                )}
                <div className="grow" />
                <label className="row">
                  <input
                    type="checkbox"
                    checked={reduce}
                    onChange={(e) => reduceMotion(e.target.checked)}
                  />
                  Reduce motion
                </label>
                <button
                  onClick={() => {
                    c.logout();
                    query("");
                    open(false);
                  }}
                >
                  <LogOut />
                  {c.auth.account} · {t[13]}
                </button>
              </aside>
            )}
            <main>
              <header className="row">
                <button
                  aria-label={t[12]}
                  onClick={() => {
                    if (innerWidth <= 850) inspect(false);
                    toggle(!rail);
                  }}
                >
                  <PanelLeft />
                </button>
                <small>{c.online ? "● Online" : t[28]}</small>
                <div className="grow" />
                {settings}
                <button
                  aria-label={t[17]}
                  onClick={() => {
                    if (innerWidth <= 850) toggle(false);
                    inspect(!panel);
                  }}
                >
                  <Activity />
                </button>
              </header>
              {c.error && (
                <button role="alert" onClick={() => c.fail("")}>
                  <TriangleAlert />
                  {c.error}
                  <X />
                </button>
              )}
              {c.pending.map((item) => (
                <button
                  key={item.op.local}
                  onClick={() => choose(item.op.local)}
                >
                  {t[14]} · {item.status} · {item.op.local.slice(0, 8)}
                </button>
              ))}
              {staff ? (
                <Staff c={c} />
              ) : (
                <>
                  <div className="scroll flow">
                    <div className="content">
                      {!c.chat ? (
                        <div className="empty">
                          <Orb active={c.busy} />
                          <h1>{welcome[lang]}</h1>
                          <div className="suggestions">
                            {[
                              [Droplets, "आमच्या भागात पाणी येत नाही"],
                              [
                                Waypoints,
                                "Complaint routed to wrong department",
                              ],
                              [FileCheck2, "Policy"],
                            ].map(([Icon, s]) => {
                              const Symbol = Icon as typeof FileCheck2;
                              return (
                                <button
                                  key={String(s)}
                                  onClick={() => {
                                    c.type(String(s));
                                    document
                                      .getElementById("composer")
                                      ?.focus();
                                  }}
                                >
                                  <Symbol />
                                  {String(s)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <>
                          {events.slice(-200).map((e) =>
                            e.kind.startsWith("message") ? (
                              <motion.p
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={
                                  e.kind === "message" ? "mine" : "reply"
                                }
                                key={e.seq}
                              >
                                {e.payload.text}
                              </motion.p>
                            ) : e.kind === "evidence" ? (
                              <small key={e.seq}>
                                Photo · {e.payload.id} · unverified
                              </small>
                            ) : null,
                          )}
                          {c.ticket ? (
                            <Receipt lang={lang} c={c} t={t} r={c.ticket} />
                          ) : c.current?.version ? (
                            <DraftCard
                              key={c.chat + c.current.version}
                              c={c}
                              t={t}
                            />
                          ) : null}
                          {c.busy && <Orb active />}
                          <div ref={end} />
                        </>
                      )}
                    </div>
                  </div>
                  <Composer c={c} t={t} />
                </>
              )}
            </main>
            {panel && (
              <aside className="panel scroll">
                <button onClick={() => inspect(false)}>
                  <Activity />
                  {t[17]}
                  <X />
                </button>
                {events
                  .filter((e) => e.kind.startsWith("node"))
                  .map((e) => (
                    <details key={e.seq}>
                      <summary>
                        {e.payload.node} · {e.kind.split(".")[1]}
                      </summary>
                      {new Date(e.at).toLocaleTimeString()} {e.payload.decision}{" "}
                      {e.payload.evidence?.join(" ")}
                    </details>
                  ))}
                <small>{c.ticket?.trace}</small>
              </aside>
            )}
            {palette && (
              <div className="shade" onClick={() => open(false)}>
                <article role="dialog" onClick={(e) => e.stopPropagation()}>
                  <input
                    autoFocus
                    placeholder={t[23]}
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                  {list}
                </article>
              </div>
            )}
          </>
        )}
      </div>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
