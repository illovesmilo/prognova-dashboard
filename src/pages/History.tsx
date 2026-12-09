import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowSquareOut, ClockCounterClockwise, DownloadSimple, MagnifyingGlass, Trash } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { useRouter } from "@/lib/router";
import { Badge, Button, Card, CardBody, Dialog, Input, Table, Td, Th } from "@/components/ui/primitives";
import { EmptyState, PageHeader } from "@/components/common/bits";
import { BAND_TONE, type Band } from "./Predict";
import { downloadText, toCsv } from "@/lib/utils";

export default function History() {
  const { t, f, pct, val, dateTime, duration } = useI18n();
  const { predictions, me, deletePrediction } = useStore();
  const { go } = useRouter();
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const isAdmin = me?.role === "admin";

  const rows = useMemo(() => {
    const mine = isAdmin ? predictions : predictions.filter((p) => p.userId === me?.id);
    const s = q.trim().toLowerCase();
    if (!s) return mine;
    return mine.filter((p) => `${p.label} ${p.note} ${p.patient.cancer_type} ${p.userName} ${p.patient.tumor_stage_group}`.toLowerCase().includes(s));
  }, [predictions, isAdmin, me, q]);

  const exportCsv = () =>
    downloadText(
      `prognova-riwayat-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(
        rows.map((p) => ({
          tanggal: p.createdAt,
          label: p.label,
          usia: p.patient.age,
          jenis_kelamin: p.patient.sex,
          stadium: p.patient.tumor_stage_group,
          jenis_kanker: p.patient.cancer_type,
          ras: p.patient.race,
          model: p.model,
          s_1th: p.s1.toFixed(4),
          s_3th: p.s3.toFixed(4),
          s_5th: p.s5.toFixed(4),
          median_hari: p.median ?? "",
          kategori: p.band,
          catatan: p.note,
          pengguna: p.userName,
        })),
      ),
    );

  return (
    <div>
      <PageHeader
        title={t.history.title}
        eyebrow={isAdmin ? t.history.adminScope : t.history.userScope}
        subtitle={t.history.subtitle}
        actions={
          <Button variant="secondary" onClick={exportCsv} disabled={!rows.length}>
            <DownloadSimple size={16} />
            {t.history.exportCsv}
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="relative w-full max-w-xs">
            <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.common.search} className="pl-9" />
          </div>
          <span className="num text-[12px] text-ink-3">{f(t.history.count, { n: rows.length })}</span>
        </div>
        <CardBody className="p-0">
          {!rows.length ? (
            <EmptyState
              icon={<ClockCounterClockwise size={22} />}
              title={t.history.empty}
              hint={t.history.emptyHint}
              action={
                <Button variant="primary" onClick={() => go("predict")}>
                  {t.nav.predict}
                </Button>
              }
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>{t.common.date}</Th>
                  <Th>{t.predict.label}</Th>
                  <Th>{t.history.profile}</Th>
                  <Th>{t.common.model}</Th>
                  <Th align="right">{t.history.s5}</Th>
                  <Th>{t.history.band}</Th>
                  {isAdmin && <Th>{t.common.user}</Th>}
                  <Th align="right">{t.common.actions}</Th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {rows.map((p) => (
                    <motion.tr key={p.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -12 }} className="group hover:bg-surface-2/60">
                      <Td className="whitespace-nowrap text-[12px]">{dateTime(p.createdAt)}</Td>
                      <Td className="font-medium text-ink">
                        {p.label || "—"}
                        {p.note && <span className="block max-w-[220px] truncate text-[12px] font-normal text-ink-3">{p.note}</span>}
                      </Td>
                      <Td className="text-[13px]">
                        <span className="num">{p.patient.age}</span> · {val(p.patient.sex)} · {val(p.patient.tumor_stage_group)} · <span className="num font-medium">{p.patient.cancer_type}</span>
                      </Td>
                      <Td className="text-[13px]">{t.modelNames[p.model]}</Td>
                      <Td align="right" mono className="font-semibold text-ink">
                        {pct(p.s5, 1)}
                        <span className="block text-[12px] font-normal text-ink-4">{p.median ? duration(p.median) : ""}</span>
                      </Td>
                      <Td>
                        <Badge tone={BAND_TONE[p.band as Band] ?? "neutral"}>{t.predict.band[p.band] ?? p.band}</Badge>
                      </Td>
                      {isAdmin && <Td className="text-[13px]">{p.userName}</Td>}
                      <Td align="right">
                        <div className="flex justify-end gap-1">
                          <Button size="icon-sm" variant="ghost" title={t.history.open} onClick={() => go("predict", { patient: p.patient })}>
                            <ArrowSquareOut size={16} />
                          </Button>
                          {(isAdmin || p.userId === me?.id) && (
                            <Button size="icon-sm" variant="ghost" title={t.common.delete} onClick={() => setConfirm(p.id)} className="hover:text-critical">
                              <Trash size={16} />
                            </Button>
                          )}
                        </div>
                      </Td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>
      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={t.common.delete}
        width={400}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirm) deletePrediction(confirm);
                setConfirm(null);
              }}
            >
              <Trash size={16} />
              {t.common.delete}
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-ink-2">{t.history.confirmDelete}</p>
      </Dialog>
    </div>
  );
}
