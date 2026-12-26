export async function health(base: string) {
  try {
    return (await fetch(base + "/health/ready")).ok ? "Online" : "Unavailable";
  } catch {
    return "Offline";
  }
}
import { useEffect, useState } from "react";
export type Draft = {
  description: string;
  category: string;
  zone: string;
  urgency: string;
  affected: number | null;
  missing?: string[];
  entities?: string[];
};
export type Chat = {
  chat: string;
  version: number;
  draft: Partial<Draft>;
  pack: string;
};
export type Ticket = {
  chat: string;
  ref: string;
  category: string;
  zone: string;
  state: string;
  version: number;
  deadline: string;
  trace: string;
  description?: string;
  incident?: string;
  restricted?: boolean;
  confidence?: number;
};
export type Activity = {
  seq: number;
  chat: string;
  kind: string;
  at: string;
  trace: string;
  payload: Partial<Ticket> & {
    text?: string;
    node?: string;
    mode?: string;
    id?: string;
    evidence?: string[];
  };
};
export type Catalog = {
  pack: string;
  items: { code: string; zone: string; hours: number; department: string }[];
};
type Session = { account: string; role: string; token: string };
export function useChat(base: string, uuid: () => string) {
  const [auth, login] = useState<Session>();
  const [history, setHistory] = useState<Chat[]>([]),
    [chat, select] = useState(""),
    [events, log] = useState<Activity[]>([]),
    [cases, list] = useState<Ticket[]>([]),
    [catalog, setCatalog] = useState<Catalog>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [online, connect] = useState(true),
    [text, type] = useState("");
  const current = history.find((h) => h.chat === chat);
  const ticket = cases.find((t) => t.chat === chat);
  async function request<T>(
    path: string,
    data?: object,
    method = data ? "POST" : "GET",
  ): Promise<T> {
    const form = data instanceof FormData;
    const resp = await fetch(base + "/api/v1/" + path, {
      method,
      headers: {
        ...(auth ? { Authorization: "Bearer " + auth.token } : {}),
        ...(!form ? { "Content-Type": "application/json" } : {}),
      },
      body: form ? data : data ? JSON.stringify(data) : undefined,
    });
    if (resp.status === 401) logout();
    if (!resp.ok) throw new Error((await resp.json()).detail || "Unavailable");
    return resp.json();
  }
  function logout() {
    login(undefined);
    setHistory([]);
    list([]);
    log([]);
    select("");
    type("");
    setCatalog(undefined);
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unavailable");
    } finally {
      wait(false);
    }
  }
  async function refresh() {
    const staff = auth?.role !== "citizen";
    const [h, c, k] = await Promise.all([
      request<Chat[]>("intake/sessions"),
      request<Ticket[]>(staff ? "officer/queue" : "grievances"),
      request<Catalog>("catalog"),
    ]);
    setHistory(h);
    list(c);
    setCatalog(k);
  }
  useEffect(() => {
    if (!auth) return;
    let active = true,
      after = 0;
    async function tick() {
      try {
        const batch = await request<Activity[]>("events?after=" + after);
        if (!active) return;
        if (batch.length || !after) {
          await refresh();
          if (!active) return;
        }
        if (batch.length) {
          after = batch[batch.length - 1].seq;
          log((old) => [...old, ...batch].slice(-1000));
        }
        connect(true);
      } catch {
        if (active) connect(false);
      }
    }
    void tick();
    const timer = setInterval(() => void tick(), 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [auth]);
  async function session() {
    if (chat && !ticket) return chat;
    const h = await request<{ chat: string }>("intake/sessions", {});
    select(h.chat);
    return h.chat;
  }
  const send = () =>
    run(async () => {
      const id = await session();
      await request("intake/sessions/" + id + "/messages", {
        text,
        version: id === chat ? (current?.version ?? 0) : 0,
      });
      type("");
      await refresh();
    });
  function save(d: Draft) {
    return run(async () => {
      const { description, category, zone, urgency, affected } = d;
      await request(
        "intake/sessions/" + chat + "/draft",
        {
          description,
          category,
          zone,
          urgency,
          affected,
          version: current?.version,
        },
        "PUT",
      );
      await refresh();
    });
  }
  function confirm() {
    return run(async () => {
      await request("intake/sessions/" + chat + "/confirm", {
        version: current?.version,
        confirm: true,
        operation: uuid(),
      });
      await refresh();
    });
  }
  function voice(file: Blob) {
    return run(async () => {
      const id = await session();
      const data = new FormData();
      data.append("file", file);
      type(
        (
          await request<{ transcript: string }>(
            "intake/sessions/" + id + "/audio?consent=true",
            data,
          )
        ).transcript,
      );
    });
  }
  return {
    auth,
    history,
    chat,
    select,
    events,
    cases,
    catalog,
    error,
    busy,
    online,
    text,
    type,
    fail,
    run,
    current,
    ticket,
    send,
    confirm,
    save,
    voice,
    request,
    refresh,
    logout,
    session,
    signin: (account: string, password: string) =>
      run(async () =>
        login(await request<Session>("auth", { account, password })),
      ),
  };
}
export type Client = ReturnType<typeof useChat>;
