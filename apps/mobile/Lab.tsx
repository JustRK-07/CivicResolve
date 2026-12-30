import { CivicMap } from "./CivicMap";
import { hotspotPins } from "@civic/contracts";
import { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  StyleSheet,
} from "react-native";
import {
  words,
  labels,
  roles,
  questions,
  promptFor,
  useLab,
  labCase,
  type Answers,
  type Client,
  type Locale,
  type Ticket,
  type Draft,
} from "@civic/contracts";
type Props = { c: Client; lang: Locale };
const s = StyleSheet.create({
  panel: {
    backgroundColor: "#f3f8f7",
    padding: 12,
    gap: 8,
    borderRadius: 16,
    marginVertical: 8,
  },
  text: { color: "#19383c", fontSize: 16 },
  button: {
    backgroundColor: "#00635c",
    padding: 12,
    minHeight: 44,
    borderRadius: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#526766",
    padding: 12,
    color: "#19383c",
    borderRadius: 10,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
function Action({ name, click }: { name: string; click: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={s.button} onPress={click}>
      <Text style={{ color: "white", fontWeight: "600" }}>{name}</Text>
    </Pressable>
  );
}
function Fields({
  c,
  lang,
  d,
  values,
  set,
  only,
}: Props & {
  d: Partial<Draft>;
  values: Answers;
  set: (a: Answers) => void;
  only?: string[];
}) {
  const k = labels(lang);
  return (
    <>
      {Object.entries(questions(c, d))
        .filter(([id]) => !only || only.includes(id))
        .map(([id, q]) => {
          const list =
            q.type === "enum"
              ? q.constraint.split("|")
              : q.type === "boolean"
                ? [true, false]
                : [];
          return (
            <View key={id}>
              <Text style={s.text}>{promptFor(lang, id, q)}</Text>
              {list.length ? (
                <View style={s.row}>
                  {list.map((v) => (
                    <Action
                      key={String(v)}
                      name={
                        (values[id] === v ? "✓ " : "") +
                        (v === true ? k.yes : v === false ? k.no : v)
                      }
                      click={() => set({ ...values, [id]: v })}
                    />
                  ))}
                </View>
              ) : (
                <TextInput
                  style={s.input}
                  value={String(values[id] ?? "")}
                  keyboardType={q.type === "integer" ? "numeric" : "default"}
                  onChangeText={(v) => {
                    const a = { ...values };
                    if (v) a[id] = q.type === "integer" ? Number(v) : v;
                    else delete a[id];
                    set(a);
                  }}
                />
              )}
            </View>
          );
        })}
    </>
  );
}
export function Assisted({
  c,
  lang,
  d,
  set,
}: Props & { d: Draft; set: (d: Draft) => void }) {
  const k = labels(lang),
    a = d.assisted,
    t = words(lang);
  return (
    <View style={s.panel}>
      <Fields
        {...{ c, lang, d }}
        values={d.answers ?? {}}
        set={(answers) => set({ ...d, answers })}
      />
      {!c.current?.draft.filed_by?.helper && (
        <Action
          name={(a ? "✓ " : "") + k.assist}
          click={() =>
            set({
              ...d,
              assisted: a ? undefined : { role: "neighbor", consent: false },
            })
          }
        />
      )}
      {a && (
        <>
          <View style={s.row}>
            {roles.map((role, i) => (
              <Action
                key={role}
                name={(a.role === role ? "✓ " : "") + k.role[i]}
                click={() => set({ ...d, assisted: { ...a, role } })}
              />
            ))}
          </View>
          {c.secure && (
            <>
              <Text style={s.text}>
                {t("Alias (optional)", "टोपणनाव (ऐच्छिक)", "उपनाम (वैकल्पिक)")}
              </Text>
              <TextInput
                style={s.input}
                value={a.alias}
                maxLength={80}
                onChangeText={(alias) =>
                  set({ ...d, assisted: { ...a, alias } })
                }
              />
              <Text style={s.text}>
                {t("Phone (optional)", "फोन (ऐच्छिक)", "फोन (वैकल्पिक)")}
              </Text>
              <TextInput
                style={s.input}
                keyboardType="phone-pad"
                value={a.phone}
                onChangeText={(phone) =>
                  set({ ...d, assisted: { ...a, phone } })
                }
              />
            </>
          )}
          <Action
            name={(a.consent ? "✓ " : "○ ") + k.consent}
            click={() => set({ ...d, assisted: { ...a, consent: !a.consent } })}
          />
        </>
      )}
    </View>
  );
}
export function PolicyCase({ c, lang, r }: Props & { r: Ticket }) {
  const [note, write] = useState(""),
    [values, set] = useState<Answers>({}),
    k = labels(lang),
    api = labCase(c, r);
  if (!r.policy_version) return null;
  return (
    <View style={s.panel}>
      <Text style={s.text}>
        {r.policy_version} · {r.level ?? 0}/3
      </Text>
      {!!r.followup?.length && c.auth?.role === "citizen" && (
        <>
          <Fields {...{ c, lang, values, set }} only={r.followup} d={r} />
          <Action name={k.save} click={() => api.answer(values)} />
        </>
      )}
      {r.state === "IN_PROGRESS" &&
        r.evidence_mode === "officer_note" &&
        c.auth?.role !== "citizen" && (
          <>
            <Text style={s.text}>{k.note}</Text>
            <TextInput
              multiline
              maxLength={1000}
              style={s.input}
              value={note}
              onChangeText={write}
            />
            <Action
              name={k.send}
              click={() => c.run(() => c.complete(r, "", undefined, note))}
            />
          </>
        )}
      {r.verification && (
        <Text style={s.text}>
          {k.review} · {r.verification.verdict} · {r.verification.similarity}% ·
          GPS {r.verification.has_gps ? "✓" : "—"}
        </Text>
      )}
      {r.verification?.pending &&
        c.auth?.role === "reviewer" &&
        (["approve", "retry", "flag"] as const).map((x) => (
          <Action key={x} name={k[x]} click={() => api.decide(x)} />
        ))}
    </View>
  );
}
export function Lab({ c, lang }: Props) {
  const [open, show] = useState(false),
    [zone, selectZone] = useState(""),
    [dept, route] = useState(""),
    [reason, explain] = useState(""),
    l = useLab(c, lang),
    k = labels(lang),
    t = words(lang);
  return (
    <>
      <Action
        name={k.title}
        click={() => {
          show(true);
          void l.load();
        }}
      />
      <Modal
        visible={open}
        presentationStyle="pageSheet"
        onRequestClose={() => show(false)}
      >
        <ScrollView
          contentContainerStyle={{
            padding: 24,
            paddingTop: 48,
            gap: 12,
            backgroundColor: "#fff",
          }}
        >
          <Action name={"× " + k.title} click={() => show(false)} />
          {!!l.error && <Text style={s.text}>{l.error}</Text>}
          {l.policy && (
            <View style={s.panel}>
              <Text style={s.text}>HackFusion · {l.policy.version}</Text>
              {l.policy.enabled && (
                <>
                  <View style={s.row}>
                    {["V1", "V2", "V3", "V4"].map((v) => (
                      <Action
                        key={v}
                        name={(v === l.target ? "✓ " : "") + v}
                        click={() => l.select(v)}
                      />
                    ))}
                  </View>
                  <Action name={k.preview} click={() => l.change(false)} />
                  {l.diff?.changes?.map((x) => (
                    <Text key={x.ref} style={s.text}>
                      {x.ref} · {x.before} → {x.after} · {x.previous_days} →{" "}
                      {x.days}
                    </Text>
                  ))}
                  {l.diff?.status === "preview" && (
                    <Action
                      name={k.activate + " " + l.target}
                      click={() => l.change(true)}
                    />
                  )}
                </>
              )}
              {l.policy.log.slice(0, 5).map((x, i) => (
                <Text style={s.text} key={i}>
                  {x.version} · {x.error || x.status}
                </Text>
              ))}
            </View>
          )}
          <Text style={s.text}>
            {k.tasks} · {l.tasks.length}
          </Text>
          {!!l.tasks.length && (
            <>
              <TextInput
                style={s.input}
                placeholderTextColor="#526766"
                placeholder="D001"
                value={dept}
                onChangeText={route}
              />
              <TextInput
                style={s.input}
                placeholderTextColor="#526766"
                placeholder={t(
                  "Transfer reason",
                  "बदलीचे कारण",
                  "स्थानांतरण का कारण",
                )}
                value={reason}
                onChangeText={explain}
              />
            </>
          )}
          {l.tasks.map((x) => (
            <View key={x.id} style={s.panel}>
              <Text style={s.text}>
                {x.ref} · {x.name} · {x.dept} ·{" "}
                {x.frozen ? "⚠" : x.status.replace("_", " ")}
              </Text>
              {(x.frozen
                ? ["release"]
                : x.status === "blocked" || x.status === "done"
                  ? []
                  : [x.status === "ready" ? "start" : "finish", "transfer"]
              ).map((action) => (
                <Action
                  key={action}
                  name={action}
                  click={() =>
                    l.act("work/" + x.id, {
                      action,
                      revision: x.revision ?? 0,
                      reason,
                      department: dept,
                    })
                  }
                />
              ))}
            </View>
          ))}
          <Text style={s.text}>
            {k.hot} · {l.spots.length}
          </Text>
          {!!l.spots.length && (
            <>
              <View style={{ height: 300 }}>
                <CivicMap
                  lang={lang}
                  online={c.online}
                  markers={hotspotPins(l.spots)}
                  selected={zone}
                  onOpen={(id) => selectZone(zone === id ? "" : id)}
                />
              </View>
              <Action name={zone || k.hot} click={() => selectZone("")} />
            </>
          )}
          {l.spots
            .filter((g) => !zone || zone === g.zone)
            .map((g) => (
              <View key={g.zone + g.category} style={s.panel}>
                <Text style={s.text}>
                  {g.recurring ? "🟠" : "🔵"} {g.zone} · {g.category}
                </Text>
                {g.cases.map((x) => (
                  <Text key={x.ref} style={s.text}>
                    {x.ref} · {x.at.slice(0, 10)}
                  </Text>
                ))}
                {g.recurring && c.auth?.role !== "district" && (
                  <Action
                    name={k.inspect}
                    click={() =>
                      l.act(
                        "hotspots/" +
                          g.cases[g.cases.length - 1].ref +
                          "/inspect",
                        {},
                      )
                    }
                  />
                )}
              </View>
            ))}
        </ScrollView>
      </Modal>
    </>
  );
}
