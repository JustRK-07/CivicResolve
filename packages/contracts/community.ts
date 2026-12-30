import { useEffect, useState } from "react";
import type { Client } from "./index";

export type Repair = {
  ref: string;
  episode: number;
  category: string;
  state: string;
  at: string;
  submitted?: boolean;
  issue?: "incomplete" | "recurring";
  id?: string;
};
type Board = {
  zone: string;
  points?: number;
  limit: number;
  opted?: boolean;
  more?: boolean;
  recognized?: boolean;
  recognition?: string;
  program?: string;
  items?: Repair[];
  history?: {
    ref: string;
    result: "pending" | "confirmed" | "rejected" | "superseded";
    points: number;
  }[];
  leaders?: {
    code: string;
    points: number;
    mine: boolean;
    recognized: boolean;
    program?: string;
  }[];
};
type Evidence = { note: string; photo: string };
export function useCommunity(c: Client, ref = "") {
  const role = c.auth?.role;
  const [data, set] = useState<Board>();
  const [busy, wait] = useState(false);
  const [zone, choose] = useState("");
  const [offset, page] = useState(0);
  const [selected, select] = useState<Repair>();
  const [proof, view] = useState<Evidence>();
  const [note, write] = useState("");
  const [photo, attach] = useState("");
  const [issue, change] = useState<"incomplete" | "recurring">("incomplete");
  const [consent, agree] = useState(false);
  const [feedback, tell] = useState<
    | "submittedCheck"
    | "confirmed"
    | "rejected"
    | "honoured"
    | "screenFailed"
    | "checkConflict"
    | "checkLimit"
    | "checkError"
    | "noRepair"
    | "checkPhoto"
    | "savedChoice"
  >();
  const zones = [...new Set(c.catalog?.items.map((x) => x.zone))].sort();
  function reset() {
    select(undefined);
    view(undefined);
    write("");
    attach("");
    agree(false);
    change("incomplete");
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell(undefined);
    try {
      await fn();
    } catch (e) {
      const status = e instanceof Error && "status" in e ? e.status : 0;
      tell(
        status === 422
          ? "screenFailed"
          : status === 409
            ? "checkConflict"
            : status === 429
              ? "checkLimit"
              : status === 404
                ? "noRepair"
                : "checkError",
      );
    } finally {
      wait(false);
    }
  }
  async function load(area = zone, start = offset) {
    const board = await c.request<Board>(
      "community?zone=" +
        encodeURIComponent(area) +
        "&ref=" +
        encodeURIComponent(ref) +
        "&offset=" +
        start,
    );
    set(board);
    choose(board.zone);
    page(start);
  }
  useEffect(() => {
    reset();
    void run(() => load());
  }, [ref, c.auth?.account]);
  const refresh = (area = zone, start = offset) =>
    run(async () => {
      reset();
      await load(area, start);
    });
  function open(item: Repair) {
    void run(async () => {
      reset();
      if (item.id)
        view(
          await c.request<Evidence>(
            "community/checks/" + encodeURIComponent(item.id),
          ),
        );
      select(item);
    });
  }
  function save(path: string, body: object, message: typeof feedback) {
    void run(async () => {
      await c.request("community/" + path, body);
      reset();
      await load();
      tell(message);
      void c.refresh().catch(() => {});
    });
  }
  const submit = () => {
    if (!selected || !consent) return;
    if (selected.id) return;
    save(
      encodeURIComponent(selected.ref) + "/report",
      { episode: selected.episode, issue, observation: note, photo, consent },
      "submittedCheck",
    );
  };
  function decide(outcome: "confirmed" | "rejected") {
    if (consent && selected?.id)
      save(
        "checks/" + encodeURIComponent(selected.id),
        { outcome, field_checked: true },
        outcome,
      );
  }
  return {
    data,
    role,
    zone,
    zones,
    offset,
    refresh,
    selected,
    open,
    reset,
    proof,
    photo,
    attach,
    issue,
    change,
    note,
    write,
    consent,
    agree,
    busy,
    feedback,
    tell,
    submit,
    decide,
    ready: !busy && consent && !!photo && note.trim().length >= 15,
    enroll: () => save("enroll", { zone, opted: !data?.opted }, "savedChoice"),
    recognize: (code: string) =>
      save("recognize/" + encodeURIComponent(code), {}, "honoured"),
  };
}
