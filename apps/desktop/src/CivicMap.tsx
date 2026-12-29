import { useEffect, useRef } from "react";
import {
  attribution,
  mapCopy,
  intakeLabelSet,
  nandedTalukas,
} from "@civic/design";
import { projectPath } from "@civic/design/mapTiles";
import { useMap, clusterTone, type MapProps } from "@civic/design/useMap";
import { StreetLayer } from "./StreetLayer";
import { locate } from "./location";
declare const __MAP_TILES__: {
  url: string;
  attribution: string;
  maxZoom: number;
};

export function CivicMap(props: MapProps) {
  const m = useMap(props, locate, __MAP_TILES__),
    { view, unit, px } = m;
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const copy = mapCopy[props.lang],
    k = intakeLabelSet(props.lang);
  useEffect(() => {
    const el = svg.current!;
    const observer = new ResizeObserver(() =>
      m.resize(Math.max(1, Math.min(el.clientWidth, el.clientHeight))),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <section className="civicMap">
      <svg
        ref={svg}
        viewBox={[view.left, view.top, view.size, view.size].join(" ")}
        aria-label={k.map}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          const start = drag.current;
          if (!start) return;
          drag.current = undefined;
          const dx = start.x - e.clientX,
            dy = start.y - e.clientY;
          if (Math.hypot(dx, dy) > 6 && !props.onPick) {
            m.move({
              ...m.frame,
              left: m.frame.left + dx * unit,
              top: m.frame.top + dy * unit,
            });
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          m.tap(
            e.clientX - r.left - (r.width - px) / 2,
            e.clientY - r.top - (r.height - px) / 2,
          );
        }}
      >
        <svg
          x={view.left}
          y={view.top}
          width={view.size}
          height={view.size}
          viewBox={[view.left, view.top, view.size, view.size].join(" ")}
        >
          {m.tiles.map((t) => (
            <image
              key={t.url}
              x={t.x}
              y={t.y}
              width={t.size}
              height={t.size}
              href={t.url}
              onError={m.fallback}
            />
          ))}
          {nandedTalukas.map((t) => (
            <path
              key={t.zone}
              d={m.satellite ? projectPath(t.path) : t.path}
              fill={m.satellite ? "none" : "#f7f6eb"}
              stroke={m.satellite ? "white" : "#688983"}
              strokeWidth={unit}
            />
          ))}
          {m.layer !== 1 && (
            <StreetLayer
              frame={m.streets}
              towns
              lang={props.lang}
              px={px}
              mercator={m.satellite}
            />
          )}
          {m.mine && (
            <>
              <circle
                cx={m.mx}
                cy={m.my}
                r={m.radius}
                fill="#106adc33"
                stroke="#12509d"
                strokeWidth={unit}
              />
              <circle
                cx={m.mx}
                cy={m.my}
                r={8 * unit}
                fill="#12509d"
                stroke="white"
                strokeWidth={2 * unit}
              />
            </>
          )}
        </svg>
      </svg>
      {m.groups.map(({ items, x, y }) => {
        const pin = clusterTone(items),
          approx = Boolean(items[0].approximate),
          active = items.some((i) => i.id === props.selected);
        const overlapsExact =
          approx &&
          m.groups.some(
            (g) =>
              !g.items[0].approximate &&
              Math.hypot(g.x - x, g.y - y) / unit < 42,
          );
        const leftPx =
          (x - view.left) / unit - px / 2 + (overlapsExact ? 44 : 0);
        const topPx = (y - view.top) / unit - px / 2;
        return (
          <button
            type="button"
            key={pin.id}
            className={"mapPoint" + (approx ? " approx" : "")}
            aria-label={pin.label}
            title={
              items.length > 1 ? `${items.length} · ${pin.label}` : pin.label
            }
            aria-pressed={active}
            tabIndex={props.onOpen ? 0 : -1}
            disabled={!props.onOpen}
            style={{
              pointerEvents: props.onOpen ? "auto" : "none",
              zIndex: approx ? 1 : 3,
              left: "calc(50% + " + leftPx + "px)",
              top: "calc(50% + " + topPx + "px)",
              background: active ? "#13262d" : pin.color,
              color: active ? "#ffffff" : (pin.ink ?? "#ffffff"),
            }}
            onClick={() => m.open(items)}
          >
            {items.length > 1 ? items.length : pin.symbol}
          </button>
        );
      })}
      <div className="mapDock">
        {m.enabled &&
          [copy[1], copy[0], k.hybrid].map((title, i) => (
            <button
              type="button"
              key={title}
              aria-pressed={i === m.layer}
              onClick={() => m.change(i)}
            >
              {title}
            </button>
          ))}
        <button type="button" aria-label={copy[3]} onClick={() => m.zoom(0.5)}>
          +
        </button>
        <button type="button" aria-label={copy[4]} onClick={() => m.zoom(2)}>
          −
        </button>
        <button type="button" aria-label={copy[5]} onClick={m.reset}>
          ↺
        </button>
        <button
          type="button"
          aria-label={m.gps.error ? k.retry + " · " + k.useGps : k.useGps}
          disabled={m.gps.busy}
          onClick={m.locateMe}
        >
          {m.gps.error ? k.retry : k.useGps}
        </button>
      </div>
      <small className="mapCredit">
        {m.gps.error || "↑ N"} ·{" "}
        <span
          style={{
            display: "inline-block",
            width: px * 0.2,
            borderBottom: "2px solid",
          }}
        >
          {m.scale}
        </span>{" "}
        {m.satellite && __MAP_TILES__.attribution
          ? __MAP_TILES__.attribution + " · "
          : ""}
        {attribution}
      </small>
      {!!m.stack.length && (
        <div className="mapStack">
          <button onClick={() => m.show([])}>{k.dismiss}</button>
          {m.stack.map((p) => (
            <button key={p.id} onClick={() => m.open([p])}>
              {p.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
