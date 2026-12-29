import { Copy } from "lucide-react";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { useQueue, useProof, type Client, type Ticket } from "@civic/contracts";
import {
  type Locale,
  journey as j,
  categoryText,
  zoneText,
  statusLabel,
  urgencyText,
  intakeLabelSet,
} from "@civic/design";
import { caseMarkers, coordinates, tagLabel } from "@civic/design/useMap";
import type { GeoTag } from "@civic/design/mapTiles";
import { QueueCharts } from "./Charts";
import { CivicMap } from "./CivicMap";

export function useMedia(query: string) {
  const [matches, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const sync = () => set(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [query]);
  return matches;
}
export function Drawer({
  lang,
  title,
  close,
  children,
  next,
}: {
  lang: Locale;
  title: string;
  close: () => void;
  children: ReactNode;
  next?: (step: number) => void;
}) {
  const k = intakeLabelSet(lang);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="caseDrawer"
      aria-label={title}
      onCancel={close}
      onKeyDown={(e) => {
        if (
          e.target instanceof Element &&
          e.target.closest("dialog") !== ref.current
        )
          return;
        if (!next) return;
        if (
          (e.target as Element).closest(
            "input,textarea,select,[contenteditable]",
          )
        )
          return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          next?.(e.key === "ArrowDown" ? 1 : -1);
        }
      }}
    >
      <div className="drawerBar">
        <strong>{title}</strong>
        {next && (
          <>
            <button aria-label={k.previousCase} onClick={() => next(-1)}>
              ↑
            </button>
            <button aria-label={k.nextCase} onClick={() => next(1)}>
              ↓
            </button>
          </>
        )}
        <button autoFocus onClick={close} aria-label={k.dismiss}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function OfficerMap({
  c,
  lang,
  children,
  tools,
}: {
  c: Client;
  lang: Locale;
  children: (r: Ticket) => ReactNode;
  tools: ReactNode;
}) {
  const q = useQueue(c),
    k = intakeLabelSet(lang),
    wide = useMedia("(min-width:1100px)");
  const [mode, change] = useState(""),
    [id, select] = useState(""),
    [only, toggle] = useState(false),
    [details, expand] = useState(false);
  const view =
    mode === "split" && !wide ? "map" : mode || (wide ? "split" : "map");
  const markers = caseMarkers(q.rows, lang, { includeZoneFallback: true }),
    unpinned = q.rows.filter((r) => !coordinates(r)),
    rows = only ? unpinned : q.rows;
  const ticket = rows.find((r) => r.ref === id);
  function next(n: number) {
    if (ticket)
      select(rows[(rows.indexOf(ticket) + n + rows.length) % rows.length].ref);
  }
  return (
    <section className="officer">
      <div className="officerTop">
        <h2>
          {j(lang, "queue")} · {q.rows.length}
        </h2>
        <input
          type="search"
          placeholder={j(lang, "query")}
          aria-label={j(lang, "query")}
          value={q.search}
          onChange={(e) => q.setSearch(e.target.value)}
        />
        <select
          aria-label={k.urgency}
          value={q.urgency}
          onChange={(e) => q.setUrgency(e.target.value)}
        >
          <option value="">{k.urgency}</option>
          {["low", "normal", "high"].map((v) => (
            <option key={v} value={v}>
              {urgencyText(v, lang)}
            </option>
          ))}
        </select>
        <button aria-expanded={details} onClick={() => expand(!details)}>
          {k.insights}
        </button>
        <div className="segment">
          {(wide ? ["map", "split", "list"] : ["map", "list"]).map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                change(v);
                toggle(false);
              }}
            >
              {k[v]}
            </button>
          ))}
        </div>
      </div>
      <div className="segment queueFilters">
        {q.tabs.map((tab) => (
          <button
            key={tab.key}
            aria-pressed={q.filter === tab.key}
            onClick={() => {
              q.setFilter(tab.key);
              toggle(false);
            }}
          >
            {j(lang, tab.key)} · {tab.count}
          </button>
        ))}
        <button
          aria-pressed={only}
          onClick={() => {
            const nextOnly = !only;
            toggle(nextOnly);
            if (nextOnly) change("list");
          }}
        >
          {k.unpinned} · {unpinned.length}
        </button>
        <span className="pinLegend" aria-label="Pin colors">
          <i className="dot red" /> {k.legendHigh}
          <i className="dot yellow" /> {k.legendNormal}
          <i className="dot green" /> {k.legendLow}
        </span>
      </div>
      {details && (
        <Drawer lang={lang} title={k.insights} close={() => expand(false)}>
          <QueueCharts c={c} lang={lang} rows={q.rows} />
          {tools}
        </Drawer>
      )}
      <div className={"caseViews " + view}>
        {view !== "list" && (
          <CivicMap
            lang={lang}
            online={c.online}
            markers={markers}
            selected={id}
            onOpen={select}
          />
        )}
        {view !== "map" && (
          <div className="caseList">
            {!rows.length && j(lang, "none")}
            {rows.map((r) => (
              <button
                key={r.ref}
                aria-pressed={r === ticket}
                ref={(el) => {
                  if (el && r === ticket)
                    el.scrollIntoView({ block: "nearest" });
                }}
                onClick={() => select(r.ref)}
              >
                <small>
                  {r.ref} · {zoneText(r.zone, lang)}
                </small>
                <strong>
                  {categoryText(r.category, lang)} ·{" "}
                  {urgencyText(r.urgency ?? "unknown", lang)}
                </strong>
                <span>{r.location?.locality || r.description}</span>
                <small>
                  {statusLabel(r.state, lang)}{" "}
                  {!["CLOSED", "RESOLVED"].includes(r.state) &&
                    Date.parse(r.deadline) < Date.now() &&
                    " · " + j(lang, "delayed")}{" "}
                  {!coordinates(r) && " · " + k.unpinned}
                </small>
              </button>
            ))}
          </div>
        )}
      </div>
      {ticket && (
        <Drawer
          lang={lang}
          title={ticket.ref}
          close={() => select("")}
          next={next}
        >
          {c.error && <p role="alert">{c.error}</p>}
          {children(ticket)}
        </Drawer>
      )}
    </section>
  );
}
export function CompletionCard({
  c,
  r,
  lang,
}: {
  c: Client;
  r: Ticket;
  lang: Locale;
}) {
  const k = intakeLabelSet(lang),
    spot = coordinates(r);
  const [data, preview] = useState(""),
    [photoSeq, bumpSeq] = useState(0),
    [tag, set] = useState<GeoTag>(),
    [confirmed, check] = useState(false);
  const reader = useRef<FileReader | null>(null);
  useEffect(() => () => reader.current?.abort(), []);
  return (
    <section className="completion">
      <label>
        {j(lang, "after")} · JPEG / PNG · 5 MB
        <input
          type="file"
          accept="image/jpeg,image/png"
          onChange={(e) => {
            reader.current?.abort();
            preview("");
            check(false);
            set(undefined);
            const file = e.target.files?.[0];
            if (!file) return;
            if (
              !["image/jpeg", "image/png"].includes(file.type) ||
              !file.size ||
              file.size > 5000000
            ) {
              c.fail("JPEG / PNG · 5 MB");
              return;
            }
            const read = new FileReader();
            reader.current = read;
            read.onerror = () => c.fail(k.photoFailed);
            read.onload = () => {
              bumpSeq((n) => n + 1);
              preview(String(read.result));
            };
            read.readAsDataURL(file);
          }}
        />
      </label>
      {data && (
        <>
          <img alt={j(lang, "after")} src={data} />
          <CivicMap
            key={photoSeq}
            lang={lang}
            online={c.online}
            spot={spot}
            markers={caseMarkers([r], lang)}
            onPick={(p) => {
              set(p);
              check(false);
            }}
          />
          {tag && (
            <>
              <strong>
                {tagLabel(tag, lang, spot, r.completion_max_distance_m)}
              </strong>
              <label className="row">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => check(e.target.checked)}
                />
                {k.confirmSpot}
              </label>
            </>
          )}
          <button
            className="primary"
            disabled={c.busy || (!!tag && !confirmed)}
            onClick={() => c.run(() => c.complete(r, data.split(",")[1], tag))}
          >
            {k.submitPhoto}
          </button>
        </>
      )}
    </section>
  );
}
export function StaffProof({
  c,
  r,
  children,
}: {
  c: Client;
  r: Ticket;
  children: (
    proof: NonNullable<ReturnType<typeof useProof>["photos"]>,
  ) => ReactNode;
}) {
  const proof = useProof(c, r);
  return proof.photos ? children(proof.photos) : null;
}

export function CaseLocation({
  c,
  r,
  lang,
}: {
  c: Client;
  r: Ticket;
  lang: Locale;
}) {
  const [expanded, expand] = useState(false);
  const k = intakeLabelSet(lang);
  return (
    <>
      {" "}
      {coordinates(r) && (
        <details onToggle={(e) => expand(e.currentTarget.open)}>
          <summary>{r.location?.locality || k.map}</summary>
          {expanded && (
            <CivicMap
              lang={lang}
              online={c.online}
              spot={coordinates(r)}
              markers={caseMarkers([r], lang)}
            />
          )}
          <button
            onClick={() =>
              void navigator.clipboard
                ?.writeText([r.location?.lat, r.location?.lon].join(", "))
                .catch(() => {})
            }
          >
            <Copy />
            {r.location?.lat}, {r.location?.lon}
          </button>
        </details>
      )}
    </>
  );
}
