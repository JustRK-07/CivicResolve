import { useState, useRef } from "react";
import { useCommunity, type Client } from "@civic/contracts";
import {
  communityText,
  localDate,
  talukaName,
  categoryText,
  statusLabel,
  type Locale,
} from "@civic/design";

type Props = { c: Client; lang: Locale; reference?: string };
export function Community({ c, lang, reference }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, show] = useState(false);
  const t = communityText(lang);
  const role = c.auth?.role;
  if (
    !role ||
    !["citizen", "district", "supervisor", "local_leader"].includes(role)
  )
    return null;
  const title = t(
    reference
      ? "flag"
      : role === "district" || role === "local_leader"
        ? "recognition"
        : role === "supervisor"
          ? "review"
          : "title",
  );
  if (role === "local_leader") return <Panel c={c} lang={lang} />;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          show(true);
          dialog.current?.showModal();
        }}
      >
        {title}
      </button>
      <dialog
        className="repairBoard"
        ref={dialog}
        aria-label={title}
        onClose={() => show(false)}
      >
        <div className="row">
          <h2 className="grow">{title}</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            {t("close")}
          </button>
        </div>
        {active && <Panel c={c} lang={lang} reference={reference} />}
      </dialog>
    </>
  );
}

function Panel({ c, lang, reference }: Props) {
  const f = useCommunity(c, reference),
    t = communityText(lang);
  const { data: d, selected: r } = f;
  const citizen = f.role === "citizen",
    district = f.role === "district" || f.role === "local_leader";
  return (
    <div className="repairBody" aria-busy={f.busy}>
      {f.feedback && (
        <p role="status" className="notice">
          {t(f.feedback)}
        </p>
      )}
      {!r && (
        <div className="row wrap">
          {!reference &&
          f.role !== "supervisor" &&
          f.role !== "local_leader" ? (
            <select
              aria-label={t("area")}
              disabled={f.busy}
              value={f.zone}
              onChange={(e) => f.refresh(e.target.value, 0)}
            >
              {f.zones.map((z) => (
                <option value={z} key={z}>
                  {talukaName(z, lang)}
                </option>
              ))}
            </select>
          ) : (
            <b>{f.zone && talukaName(f.zone, lang)}</b>
          )}
          <button type="button" disabled={f.busy} onClick={() => f.refresh()}>
            {t("refresh")}
          </button>
        </div>
      )}
      {f.busy && <progress />}
      {r ? (
        <section>
          <button type="button" disabled={f.busy} onClick={f.reset}>
            ← {t("back")}
          </button>
          <strong>
            {categoryText(r.category, lang)} · {r.ref}
          </strong>
          {citizen ? (
            <>
              <p>{t("explain")}</p>
              <div className="row wrap">
                {(["incomplete", "recurring"] as const).map((key) => (
                  <button
                    type="button"
                    aria-pressed={key === f.issue}
                    className={key === f.issue ? "primary" : "secondary"}
                    key={key}
                    onClick={() => f.change(key)}
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
              <label>
                {t("observation")}
                <textarea
                  rows={3}
                  value={f.note}
                  maxLength={600}
                  onChange={(e) => f.write(e.target.value)}
                />
              </label>
              <label>
                {t("evidence")}
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={(e) => {
                    f.attach("");
                    const file = e.target.files?.[0];
                    if (
                      !file ||
                      file.size > 5000000 ||
                      !["image/jpeg", "image/png"].includes(file.type)
                    )
                      return f.tell("checkPhoto");
                    const reader = new FileReader();
                    reader.onload = () => {
                      f.tell(undefined);
                      f.attach(String(reader.result).split(",")[1]);
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </>
          ) : (
            f.proof && (
              <>
                <b>{r.issue && t(r.issue)}</b>
                <p>{f.proof.note}</p>
                <img
                  alt={t("evidence")}
                  src={"data:image/jpeg;base64," + f.proof.photo}
                />
              </>
            )
          )}
          <label className="row">
            <input
              type="checkbox"
              checked={f.consent}
              onChange={(e) => f.agree(e.target.checked)}
            />
            {t(citizen ? "consent" : "field")}
          </label>
          {citizen ? (
            <button
              type="button"
              className="primary"
              disabled={!f.ready}
              onClick={f.submit}
            >
              {t("send")}
            </button>
          ) : (
            <div className="row wrap">
              <button
                type="button"
                className="primary"
                disabled={!f.consent || f.busy}
                onClick={() => f.decide("confirmed")}
              >
                {t("verify")}
              </button>
              <button
                type="button"
                disabled={!f.consent || f.busy}
                onClick={() => f.decide("rejected")}
              >
                {t("reject")}
              </button>
            </div>
          )}
        </section>
      ) : (
        d && (
          <>
            {d.leaders && (
              <section className="notice">
                {citizen && (
                  <strong>
                    {t("points")} · {d.points}
                  </strong>
                )}
                {d.recognized && (
                  <b>
                    {t("honoured")} {d.recognition}
                  </b>
                )}
                <b>
                  {t("top")} {d.limit} · {talukaName(d.zone, lang)}
                </b>
                <small>
                  {t("demo")} {d.program}
                </small>
                {citizen && <small>{t("privacy")}</small>}
                {citizen && !!d.points && (
                  <button type="button" disabled={f.busy} onClick={f.enroll}>
                    {t(d.opted ? "leave" : "join")}
                  </button>
                )}
                {d.leaders.map((l, i) => (
                  <div key={l.code} className="row wrap">
                    <b>
                      #{i + 1} · {l.mine ? t("you") : l.code.slice(0, 8)}
                    </b>
                    <span>
                      {l.points} {t("points")}
                    </span>
                    {l.recognized ? (
                      <small>
                        ✓ {t("honoured")} {l.program}
                      </small>
                    ) : (
                      district && (
                        <button
                          type="button"
                          className="primary"
                          disabled={f.busy}
                          onClick={() => f.recognize(l.code)}
                        >
                          {t("recognise")}
                        </button>
                      )
                    )}
                  </div>
                ))}
              </section>
            )}
            {d.history && d.history.length > 0 && (
              <details>
                <summary>
                  {t("history")} · {d.history.length}
                </summary>
                {d.history.map((h, i) => (
                  <p key={i}>
                    {h.ref} · {t(h.result)} · +{h.points}
                  </p>
                ))}
              </details>
            )}
            {!d.items?.length && !d.leaders?.length && (
              <p>{t(district ? "noLeaders" : "empty")}</p>
            )}
            {d.items?.map((item) => (
              <section key={item.id ?? item.ref} className="notice">
                <strong>
                  {categoryText(item.category, lang)} ·{" "}
                  {item.issue ? t(item.issue) : statusLabel(item.state, lang)}
                </strong>
                <small>
                  {item.ref} · {localDate(lang, item.at)}
                </small>
                <button
                  type="button"
                  className="secondary"
                  disabled={f.busy || item.submitted}
                  onClick={() => f.open(item)}
                >
                  {t(
                    item.submitted ? "submitted" : citizen ? "flag" : "review",
                  )}
                </button>
              </section>
            ))}
            <div className="row">
              {f.offset > 0 && (
                <button
                  type="button"
                  disabled={f.busy}
                  onClick={() => f.refresh(f.zone, f.offset - 10)}
                >
                  {t("previous")}
                </button>
              )}
              {d.more && (
                <button
                  type="button"
                  disabled={f.busy}
                  onClick={() => f.refresh(f.zone, f.offset + 10)}
                >
                  {t("next")}
                </button>
              )}
            </div>
          </>
        )
      )}
    </div>
  );
}
