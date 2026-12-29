import {
  BarChart3,
  Copy,
  List,
  Map as MapIcon,
  MapPin,
  SlidersHorizontal,
  X,
} from "lucide-react";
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
function sevClass(r: Ticket) {
  const late =
    !["RESOLVED", "CLOSED"].includes(r.state) &&
    Date.parse(r.deadline) < Date.now();
  if (late) return "sev-overdue";
  if (r.urgency === "high") return "sev-high";
  if (r.urgency === "low" || r.state === "RESOLVED") return "sev-low";
  return "sev-normal";
}
function TicketMeta({
  r,
  lang,
  compact = false,
}: {
  r: Ticket;
  lang: Locale;
  compact?: boolean;
}) {
  const k = intakeLabelSet(lang);
  const copy = (value: string) =>
    void navigator.clipboard?.writeText(value).catch(() => {});
  const deadline = r.deadline
    ? new Date(r.deadline).toLocaleDateString(lang, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
  const coords = coordinates(r)
    ? `${r.location!.lat!.toFixed(5)}, ${r.location!.lon!.toFixed(5)}`
    : "";
  return (
    <div className="kvGroup">
      <div className="kvCard">
        <div className="kvRow">
          <span>{k.category}</span>
          <span className="kvChip">{categoryText(r.category, lang)}</span>
        </div>
        <div className="kvRow">
          <span>{k.status}</span>
          <span className="kvChip outline">{statusLabel(r.state, lang)}</span>
        </div>
        <div className="kvRow">
          <span>{j(lang, "due")}</span>
          <strong>{deadline}</strong>
        </div>
      </div>
      <div className="kvCard">
        <div className="kvRow">
          <span>{k.locality}</span>
          <span className="kvVal">
            {r.location?.locality || zoneText(r.zone, lang)}
            {!compact && (
              <button
                type="button"
                className="iconBtn"
                aria-label={`${k.copyValue} · ${k.locality}`}
                onClick={() =>
                  copy(r.location?.locality || zoneText(r.zone, lang))
                }
              >
                <Copy />
              </button>
            )}
          </span>
        </div>
        <div className="kvRow">
          <span>{k.coordinates}</span>
          <span className="kvVal">
            {coords || k.unpinned}
            {!compact && coords && (
              <button
                type="button"
                className="iconBtn"
                aria-label={`${k.copyValue} · ${k.coordinates}`}
                onClick={() => copy(coords)}
              >
                <Copy />
              </button>
            )}
          </span>
        </div>
        {!compact && (
          <div className="kvRow">
            <span>{k.area}</span>
            <strong>{zoneText(r.zone, lang)}</strong>
          </div>
        )}
      </div>
    </div>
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
    wide = useMedia("(min-width:1024px)");
  const [mode, change] = useState(""),
    [id, select] = useState(""),
    [cat, setCat] = useState(""),
    [only, toggle] = useState(false),
    [details, expand] = useState(false),
    [filterOpen, setFilterOpen] = useState(false);
  const view =
    mode === "split" && !wide ? "map" : mode || (wide ? "split" : "map");
  const categories = Array.from(
    new Set([...(cat ? [cat] : []), ...q.rows.map((r) => r.category)]),
  ).slice(0, 8);
  const visibleRows = cat ? q.rows.filter((r) => r.category === cat) : q.rows;
  const markers = caseMarkers(visibleRows, lang, { includeZoneFallback: true }),
    unpinned = visibleRows.filter((r) => !coordinates(r)),
    rows = only ? unpinned : visibleRows;
  const ticket = rows.find((r) => r.ref === id);
  useEffect(() => {
    if ((!wide || !ticket) && !filterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (filterOpen) setFilterOpen(false);
      else if (wide && ticket) select("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wide, ticket, filterOpen]);
  function next(n: number) {
    if (ticket)
      select(rows[(rows.indexOf(ticket) + n + rows.length) % rows.length].ref);
  }
  const late = (r: Ticket) =>
    !["RESOLVED", "CLOSED"].includes(r.state) &&
    Date.parse(r.deadline) < Date.now();
  const topBar = (
    <div className="floatingFilters">
      <div className="catPills">
        <button
          type="button"
          className={!cat ? "chip active" : "chip"}
          aria-pressed={!cat}
          onClick={() => setCat("")}
        >
          {j(lang, "all")} {q.rows.length}
        </button>
        {categories.map((code) => (
          <button
            type="button"
            key={code}
            className={cat === code ? "chip active" : "chip"}
            aria-pressed={cat === code}
            onClick={() => setCat(cat === code ? "" : code)}
          >
            {categoryText(code, lang)}
          </button>
        ))}
      </div>
      <div className="barActions">
        <input
          type="search"
          placeholder={j(lang, "query")}
          aria-label={j(lang, "query")}
          value={q.search}
          onChange={(e) => q.setSearch(e.target.value)}
        />
        <button
          type="button"
          className="darkPill"
          aria-pressed={view === "list"}
          onClick={() => {
            change(view === "list" ? (wide ? "split" : "map") : "list");
            toggle(false);
          }}
        >
          {view === "list" ? <MapIcon /> : <List />}
          {view === "list" ? k.map : k.list}
        </button>
        <button
          type="button"
          className="iconSquare"
          aria-label={k.urgency}
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(!filterOpen)}
        >
          <SlidersHorizontal />
        </button>
      </div>
      {filterOpen && (
        <div className="filterPop">
          <label>
            {k.urgency}
            <select
              aria-label={k.urgency}
              value={q.urgency}
              onChange={(e) => q.setUrgency(e.target.value)}
            >
              <option value="">{j(lang, "all")}</option>
              {["low", "normal", "high"].map((v) => (
                <option key={v} value={v}>
                  {urgencyText(v, lang)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              setFilterOpen(false);
              expand(true);
            }}
          >
            <BarChart3 /> {k.insights}
          </button>
        </div>
      )}
    </div>
  );
  const bottomBar = (
    <div className="mapStatusBar">
      {q.tabs.map((tab) => (
        <button
          type="button"
          key={tab.key}
          aria-pressed={q.filter === tab.key && !only}
          onClick={() => {
            q.setFilter(tab.key);
            toggle(false);
          }}
        >
          <i className={"statusDot " + tab.key} />
          {j(lang, tab.key)} {tab.count}
        </button>
      ))}
      <button
        type="button"
        title={k.unpinned}
        aria-pressed={only}
        onClick={() => {
          const nextOnly = !only;
          toggle(nextOnly);
          if (nextOnly) change("list");
        }}
      >
        <i className="statusDot approx" />
        {k.unpinnedShort} {unpinned.length}
      </button>
    </div>
  );
  const popover = ticket ? (
    <>
      <div className="popHead">
        <div>
          <strong>{ticket.ref}</strong>
          <div className="pillRow">
            <span className={"sevPill " + sevClass(ticket)}>
              {late(ticket)
                ? j(lang, "delayed")
                : urgencyText(ticket.urgency ?? "unknown", lang)}
            </span>
            <span className="kvChip outline">
              {statusLabel(ticket.state, lang)}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="iconBtn"
          aria-label={k.dismiss}
          onClick={() => select("")}
        >
          <X />
        </button>
      </div>
      <TicketMeta r={ticket} lang={lang} compact />
    </>
  ) : undefined;
  return (
    <section className="officerShell">
      <nav className="officerRail" aria-label={j(lang, "queue")}>
        <button
          type="button"
          aria-pressed={view === "list" && !only}
          onClick={() => {
            change("list");
            toggle(false);
          }}
        >
          <List />
          <span>{k.list}</span>
        </button>
        <button
          type="button"
          aria-pressed={view !== "list"}
          onClick={() => {
            change(wide ? "split" : "map");
            toggle(false);
          }}
        >
          <MapIcon />
          <span>{k.map}</span>
        </button>
        <button
          type="button"
          aria-pressed={only}
          title={`${k.unpinned} (${unpinned.length})`}
          onClick={() => {
            toggle(!only);
            if (!only) change("list");
          }}
        >
          <MapPin />
          <span>{k.unpinnedShort}</span>
          {unpinned.length > 0 && (
            <b className="railBadge">{unpinned.length}</b>
          )}
        </button>
        <button
          type="button"
          aria-expanded={details}
          onClick={() => expand(!details)}
        >
          <BarChart3 />
          <span>{k.insightsShort}</span>
        </button>
      </nav>
      <div className="officerStage">
        {details && (
          <Drawer lang={lang} title={k.insights} close={() => expand(false)}>
            <QueueCharts c={c} lang={lang} rows={q.rows} />
            {tools}
          </Drawer>
        )}
        <div
          className={"caseViews " + view + (ticket && wide ? " hasTicket" : "")}
        >
          {ticket && wide && (
            <aside role="dialog" aria-label={ticket.ref} className="smartCard">
              <div className="smartHead">
                <div>
                  <h2>{ticket.ref}</h2>
                  <div className="pillRow">
                    <span className={"sevPill " + sevClass(ticket)}>
                      {late(ticket)
                        ? j(lang, "delayed")
                        : urgencyText(ticket.urgency ?? "unknown", lang)}
                    </span>
                    <span className="kvChip outline">
                      {statusLabel(ticket.state, lang)}
                    </span>
                  </div>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="iconBtn"
                    aria-label={k.previousCase}
                    onClick={() => next(-1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="iconBtn"
                    aria-label={k.nextCase}
                    onClick={() => next(1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="iconBtn"
                    aria-label={k.dismiss}
                    onClick={() => select("")}
                  >
                    <X />
                  </button>
                </div>
              </div>
              <div className="smartScroll">
                {c.error && <p role="alert">{c.error}</p>}
                <TicketMeta r={ticket} lang={lang} />
                <div className="smartBody">{children(ticket)}</div>
              </div>
            </aside>
          )}
          {view !== "list" && (
            <CivicMap
              lang={lang}
              online={c.online}
              markers={markers}
              selected={id}
              onOpen={select}
              topBar={topBar}
              bottomBar={bottomBar}
              popover={wide && view !== "list" ? popover : undefined}
            />
          )}
          {(view === "list" || (view === "split" && !ticket)) && (
            <div className="caseList">
              {view === "list" && topBar}
              {!rows.length && <p className="emptyNote">{j(lang, "none")}</p>}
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
                  <div className="row wrap">
                    <span className={"sevPill " + sevClass(r)}>
                      {late(r)
                        ? j(lang, "delayed")
                        : urgencyText(r.urgency ?? "unknown", lang)}
                    </span>
                    <small>
                      {r.ref} · {zoneText(r.zone, lang)}
                    </small>
                  </div>
                  <strong>{categoryText(r.category, lang)}</strong>
                  <span>{r.location?.locality || r.description}</span>
                  <small>
                    {statusLabel(r.state, lang)}
                    {!coordinates(r) && " · " + k.unpinned}
                  </small>
                </button>
              ))}
              {view === "list" && bottomBar}
            </div>
          )}
        </div>
        {ticket && !wide && (
          <Drawer
            lang={lang}
            title={ticket.ref}
            close={() => select("")}
            next={next}
          >
            {c.error && <p role="alert">{c.error}</p>}
            <TicketMeta r={ticket} lang={lang} />
            {children(ticket)}
          </Drawer>
        )}
      </div>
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
