import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Database, Gear, PencilSimple, Trash, UserPlus, Users, X } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { useStore, type Role, type Settings } from "@/lib/store";
import { type ModelKey } from "@/data/research";
import { M, MODEL_KEYS } from "@/lib/models/engine";
import { Badge, Button, Card, CardBody, CardHeader, Dialog, Field, Input, Segmented, Switch, Table, Tabs, Td, Th } from "@/components/ui/primitives";
import { EmptyState, KV, Note, PageHeader } from "@/components/common/bits";
import { useToast } from "@/components/common/toast";

type Tab = "users" | "datasets" | "settings";

export default function Admin() {
  const { t } = useI18n();
  const { datasets } = useStore();
  const [tab, setTab] = useState<Tab>("users");
  const pending = datasets.filter((d) => d.status === "pending").length;
  return (
    <div>
      <PageHeader title={t.admin.title} subtitle={t.admin.subtitle} />
      <Tabs<Tab>
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: "users", label: t.admin.tabUsers, icon: <Users size={16} /> },
          { value: "datasets", label: t.admin.tabDatasets, icon: <Database size={16} />, count: pending || undefined },
          { value: "settings", label: t.admin.tabSettings, icon: <Gear size={16} /> },
        ]}
      />
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {tab === "users" && <UsersTab />}
          {tab === "datasets" && <DatasetsTab />}
          {tab === "settings" && <SettingsTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

type Draft = { id?: string; username: string; name: string; role: Role; unit: string; active: boolean; password: string };

function UsersTab() {
  const { t, dateTime } = useI18n();
  const { users, me, saveUser } = useStore();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const open = (d?: Draft) => {
    setErr(null);
    setDraft(d ?? { username: "", name: "", role: "user", unit: "", active: true, password: "" });
  };
  const submit = () => {
    if (!draft) return;
    if (!draft.username.trim() || !draft.name.trim()) return setErr(t.common.required);
    if ((!draft.id || draft.password) && draft.password.length < 8) return setErr(t.admin.pwRule);
    const r = saveUser({ ...draft, password: draft.password || undefined });
    if (r === "exists") return setErr(t.admin.userExists);
    if (r === "self") return setErr(t.admin.cannotSelf);
    setDraft(null);
    toast(t.admin.userSaved);
  };

  return (
    <Card>
      <CardHeader
        title={t.admin.tabUsers}
        actions={
          <Button variant="primary" size="sm" onClick={() => open()}>
            <UserPlus size={16} />
            {t.admin.addUser}
          </Button>
        }
      />
      <CardBody className="pt-3">
        <Table>
          <thead>
            <tr>
              <Th>{t.admin.name}</Th>
              <Th>{t.login.username}</Th>
              <Th>{t.topbar.role}</Th>
              <Th>{t.admin.unit}</Th>
              <Th>{t.common.status}</Th>
              <Th>{t.admin.lastLogin}</Th>
              <Th align="right">{t.common.actions}</Th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-surface-2/60">
                <Td className="font-medium text-ink">
                  {u.name} {u.id === me?.id && <span className="ml-1 inline-block size-1.5 rounded-full bg-accent align-middle" title={t.topbar.signedInAs} />}
                </Td>
                <Td mono>@{u.username}</Td>
                <Td>
                  <Badge tone={u.role === "admin" ? "neutral" : "accent"}>{t.roles[u.role]}</Badge>
                </Td>
                <Td className="text-[13px]">{u.unit || "—"}</Td>
                <Td>
                  <Badge tone={u.active ? "good" : "neutral"}>{u.active ? t.admin.active : t.admin.inactive}</Badge>
                </Td>
                <Td className="whitespace-nowrap text-[12px]">{u.lastLogin ? dateTime(u.lastLogin) : t.admin.never}</Td>
                <Td align="right">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => open({ id: u.id, username: u.username, name: u.name, role: u.role, unit: u.unit, active: u.active, password: "" })}
                    title={t.common.edit}
                  >
                    <PencilSimple size={16} />
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </CardBody>
      <Dialog
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? t.common.edit : t.admin.addUser}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" onClick={submit}>
              {t.common.save}
            </Button>
          </>
        }
      >
        {draft && (
          <div className="grid gap-3.5">
            <Field label={t.admin.name}>
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.login.username}>
                <Input value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value.replace(/\s/g, "") })} />
              </Field>
              <Field label={t.admin.unit}>
                <Input value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} />
              </Field>
            </div>
            <Field label={t.topbar.role}>
              <Segmented<Role>
                className="grid grid-cols-2"
                value={draft.role}
                onChange={(r) => setDraft({ ...draft, role: r })}
                options={[
                  { value: "user", label: t.roles.user },
                  { value: "admin", label: t.roles.admin },
                ]}
              />
            </Field>
            <Field label={draft.id ? t.admin.resetPw : t.login.password} hint={t.admin.pwRule}>
              <Input
                type="password"
                autoComplete="new-password"
                value={draft.password}
                onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                placeholder={draft.id ? t.admin.newPassword : ""}
              />
            </Field>
            <Switch checked={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} label={draft.active ? t.admin.active : t.admin.inactive} />
            {err && <div className="rounded-lg bg-critical-soft px-3 py-2 text-[13px] text-critical">{err}</div>}
          </div>
        )}
      </Dialog>
    </Card>
  );
}

function DatasetsTab() {
  const { t, num, int, dateTime, duration, pct } = useI18n();
  const { datasets, reviewDataset, deleteDataset } = useStore();
  const tone = { pending: "warn", approved: "good", rejected: "critical" } as const;
  const label = { pending: t.admin.statusPending, approved: t.admin.statusApproved, rejected: t.admin.statusRejected };
  if (!datasets.length)
    return (
      <Card>
        <EmptyState icon={<Database size={22} />} title={t.data.noDatasets} />
      </Card>
    );
  return (
    <Card>
      <CardBody className="pt-4">
        <Table>
          <thead>
            <tr>
              <Th>{t.admin.dsName}</Th>
              <Th>{t.admin.dsOwner}</Th>
              <Th align="right">{t.admin.dsRows}</Th>
              <Th align="right">{t.common.median}</Th>
              <Th align="right">S(5)</Th>
              <Th align="right">{t.admin.dsC}</Th>
              <Th>{t.common.status}</Th>
              <Th align="right">{t.common.actions}</Th>
            </tr>
          </thead>
          <tbody>
            {datasets.map((d) => (
              <tr key={d.id} className="hover:bg-surface-2/60">
                <Td className="font-medium text-ink">
                  {d.name}
                  <span className="block text-[12px] font-normal text-ink-3">
                    {d.fileName} · {dateTime(d.uploadedAt)}
                  </span>
                </Td>
                <Td className="text-[13px]">{d.userName}</Td>
                <Td align="right" mono>
                  {int(d.used)}
                  <span className="block text-[12px] text-ink-4">{int(d.events)} ev.</span>
                </Td>
                <Td align="right" mono>
                  {d.medianOS ? duration(d.medianOS) : "–"}
                </Td>
                <Td align="right" mono>
                  {d.s5 === null ? "–" : pct(d.s5, 1)}
                </Td>
                <Td align="right" mono>
                  {d.cExternal ? MODEL_KEYS.map((m: ModelKey) => num(d.cExternal?.[m] ?? NaN, 3)).join(" · ") : "–"}
                </Td>
                <Td>
                  <Badge tone={tone[d.status]}>{label[d.status]}</Badge>
                  {d.reviewedBy && <span className="block text-[12px] text-ink-4">{d.reviewedBy}</span>}
                </Td>
                <Td align="right">
                  <div className="flex justify-end gap-1">
                    {d.status !== "approved" && (
                      <Button size="icon-sm" variant="ghost" title={t.admin.approve} onClick={() => reviewDataset(d.id, "approved")} className="hover:text-good">
                        <Check size={16} weight="bold" />
                      </Button>
                    )}
                    {d.status !== "rejected" && (
                      <Button size="icon-sm" variant="ghost" title={t.admin.reject} onClick={() => reviewDataset(d.id, "rejected")} className="hover:text-serious">
                        <X size={16} weight="bold" />
                      </Button>
                    )}
                    <Button size="icon-sm" variant="ghost" title={t.common.delete} onClick={() => deleteDataset(d.id)} className="hover:text-critical">
                      <Trash size={16} />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </CardBody>
    </Card>
  );
}

function SettingsTab() {
  const { t, pct } = useI18n();
  const { settings, updateSettings, resetAll } = useStore();
  const toast = useToast();
  const [s, setS] = useState<Settings>(settings);
  const [confirm, setConfirm] = useState(false);
  const th = s.thresholds;
  const valid = th.low > th.mid && th.mid > th.high;
  const slider = (key: keyof Settings["thresholds"], label: string) => (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-ink-2">{label}</span>
        <span className="num font-semibold text-ink">{pct(th[key], 0)}</span>
      </div>
      <input
        type="range"
        min={0.05}
        max={0.95}
        step={0.05}
        value={th[key]}
        onChange={(e) => setS({ ...s, thresholds: { ...th, [key]: Number(e.target.value) } })}
        className="slider"
        style={{ ["--fill" as string]: `${((th[key] - 0.05) / 0.9) * 100}%` }}
      />
    </div>
  );
  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <Card className="xl:col-span-7">
        <CardHeader title={t.admin.tabSettings} />
        <CardBody className="grid gap-5 pt-3">
          <Field label={t.admin.settingsHospital} hint={t.admin.settingsHospitalHint}>
            <Input value={s.hospital} onChange={(e) => setS({ ...s, hospital: e.target.value })} maxLength={80} />
          </Field>
          <Field label={t.admin.settingsModel}>
            <Segmented<ModelKey>
              className="grid grid-cols-3"
              value={s.defaultModel}
              onChange={(m) => setS({ ...s, defaultModel: m })}
              options={MODEL_KEYS.map((m) => ({ value: m, label: m === "sst" ? "SST" : t.modelNames[m] }))}
            />
          </Field>
          <div className="grid gap-3">
            <div className="text-[13px] font-medium text-ink-2">{t.admin.settingsThresholds}</div>
            <div
              className="h-2 overflow-hidden rounded-full"
              style={{
                background: `linear-gradient(90deg, var(--critical) 0 ${th.high * 100}%, var(--serious) ${th.high * 100}% ${th.mid * 100}%, var(--warn) ${th.mid * 100}% ${th.low * 100}%, var(--good) ${th.low * 100}% 100%)`,
              }}
            />
            {slider("low", t.admin.thLow)}
            {slider("mid", t.admin.thMid)}
            {slider("high", t.admin.thHigh)}
            <div className="text-[12px] text-ink-3">{t.admin.thRest}</div>
            {!valid && <Note tone="warn">{`${t.admin.thLow} > ${t.admin.thMid} > ${t.admin.thHigh}`}</Note>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setS(settings)}>
              {t.common.reset}
            </Button>
            <Button
              variant="primary"
              disabled={!valid}
              onClick={() => {
                updateSettings(s);
                toast(t.admin.settingsSaved);
              }}
            >
              {t.common.save}
            </Button>
          </div>
        </CardBody>
      </Card>
      <div className="grid content-start gap-4 xl:col-span-5">
        <Card>
          <CardHeader title={t.admin.resetData} desc={t.admin.resetDataHint} />
          <CardBody className="pt-3">
            <Button variant="danger" onClick={() => setConfirm(true)}>
              <Trash size={16} />
              {t.admin.resetData}
            </Button>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t.admin.version} />
          <CardBody className="divide-y divide-line pt-2">
            <KV k="PROGNOVA" v="1.0.0" />
            <KV k={t.common.model} v="TCGA-CDR · split 80/20 · seed 42" />
            <KV k="Features" v={M.features.length} />
          </CardBody>
        </Card>
      </div>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t.admin.resetData}
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                resetAll();
                setS({ ...settings });
                setConfirm(false);
              }}
            >
              <Trash size={16} />
              {t.common.delete}
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-ink-2">{t.admin.resetConfirm}</p>
      </Dialog>
    </div>
  );
}
