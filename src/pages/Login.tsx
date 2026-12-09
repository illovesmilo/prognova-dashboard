import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { animate, createDrawable, stagger } from "animejs";
import { Eye, EyeSlash, LockSimple, ShieldCheck, Stethoscope, User, WarningCircle, ArrowRight, CircleNotch } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { useStore, DEMO_ACCOUNTS, type Role } from "@/lib/store";
import { km, cohort } from "@/data";
import { Button, Checkbox, Segmented, inputCls } from "@/components/ui/primitives";
import { Logo } from "@/components/common/bits";
import { useToast } from "@/components/common/toast";
import { cn } from "@/lib/utils";
import { LangThemeBar } from "@/components/layout/LangThemeBar";

const W = 520;
const H = 300;
const X0 = 44;
const X1 = 500;
const Y0 = 20;
const Y1 = 250;
const sx = (d: number) => X0 + (d / 3650) * (X1 - X0);
const sy = (s: number) => Y0 + (1 - s) * (Y1 - Y0);
const STAGE_LINES = ["Stage I", "Stage II", "Stage III", "Stage IV"];

function stepPath(s: (number | null)[], until: number | null) {
  let d = `M ${sx(0)} ${sy(1)}`;
  km.grid.forEach((t, i) => {
    if (i === 0 || (until !== null && t > until)) return;
    const v = s[i];
    if (v === null || v === undefined) return;
    d += ` H ${sx(t).toFixed(1)} V ${sy(v).toFixed(1)}`;
  });
  return d;
}

function HeroChart() {
  const { lang, num, t } = useI18n();
  const svgRef = useRef<SVGSVGElement>(null);
  const scanRef = useRef<SVGGElement>(null);
  const readRef = useRef<SVGTextElement>(null);
  const curves = useMemo(
    () =>
      STAGE_LINES.map((st, i) => {
        const c = km.groups.tumor_stage_group[st];
        const lastIdx = km.grid.findIndex((g) => c.until !== null && g > c.until);
        const end = lastIdx > 0 ? lastIdx - 1 : km.grid.length - 1;
        return { st, d: stepPath(c.s, c.until), color: `var(--chart-${i + 1})`, end: { x: sx(km.grid[end]), y: sy(c.s[end] ?? 0) } };
      }),
    [],
  );
  const overall = km.overall;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lines = svg.querySelectorAll<SVGPathElement>("path[data-km]");
    const dots = svg.querySelectorAll<SVGGElement>("g[data-end]");
    if (reduce) return;
    const draw = animate(createDrawable(lines), { draw: ["0 0", "0 1"], duration: 1800, delay: stagger(220, { start: 200 }), ease: "inOutQuad" });
    const pop = animate(dots, { opacity: [0, 1], scale: [0.4, 1], duration: 500, delay: stagger(220, { start: 1700 }), ease: "outBack(2)" });
    // a probe that sweeps across the overall curve and reads S(t)
    const probe = { t: 120 };
    const sweep = animate(probe, {
      t: [120, 3500],
      duration: 9000,
      delay: 2200,
      loop: true,
      alternate: true,
      ease: "inOutSine",
      onUpdate: () => {
        const i = Math.min(km.grid.length - 1, Math.round(probe.t / 30.4375));
        const s = overall.s[i] ?? 0;
        if (scanRef.current) scanRef.current.setAttribute("transform", `translate(${sx(probe.t).toFixed(1)},0)`);
        const dot = scanRef.current?.querySelector("circle");
        dot?.setAttribute("cy", sy(s).toFixed(1));
        if (readRef.current) readRef.current.textContent = `t ${num(probe.t / 365.25, 1)} ${t.common.yearShort} · S ${num(s, 2)}`;
      },
    });
    return () => {
      draw.pause();
      pop.pause();
      sweep.pause();
    };
  }, [overall, num, t, lang]);

  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Kaplan-Meier">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={X0} x2={X1} y1={sy(v)} y2={sy(v)} stroke="var(--grid-line)" strokeWidth={1} />
          <text x={X0 - 8} y={sy(v) + 3.5} textAnchor="end" className="num" fontSize="12" fill="var(--ink-4)">
            {num(v, 2)}
          </text>
        </g>
      ))}
      {[0, 2, 4, 6, 8, 10].map((y) => (
        <text key={y} x={sx(y * 365)} y={Y1 + 18} textAnchor="middle" className="num" fontSize="12" fill="var(--ink-4)">
          {y}
          {y === 10 ? ` ${t.common.yearShort}` : ""}
        </text>
      ))}
      <line x1={X0} x2={X1} y1={Y1} y2={Y1} stroke="var(--axis)" />
      <path d={stepPath(overall.s, overall.until)} fill="none" stroke="var(--ink-4)" strokeWidth={1.25} strokeDasharray="3 4" />
      {curves.map((c) => (
        <path key={c.st} data-km d={c.d} fill="none" stroke={c.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {curves.map((c) => (
        <g key={c.st} data-end style={{ transformOrigin: `${c.end.x}px ${c.end.y}px` }}>
          <circle cx={c.end.x} cy={c.end.y} r={4.5} fill={c.color} stroke="var(--surface)" strokeWidth={2} />
          <text x={c.end.x + 8} y={c.end.y + 3.5} fontSize="12" fontWeight={600} fill="var(--ink-2)">
            {c.st.replace("Stage ", "")}
          </text>
        </g>
      ))}
      <g ref={scanRef} transform={`translate(${sx(120)},0)`}>
        <line y1={Y0 - 6} y2={Y1} stroke="var(--accent)" strokeWidth={1} strokeDasharray="2 3" opacity={0.75} />
        <circle cx={0} cy={sy(0.9)} r={7} fill="var(--accent)" opacity={0.18} />
        <circle cx={0} cy={sy(0.9)} r={3.5} fill="var(--accent)" />
      </g>
      <text ref={readRef} x={X1} y={Y0 - 6} textAnchor="end" className="num" fontSize="12" fill="var(--accent)" />
    </svg>
  );
}

export default function Login() {
  const { t, f, int } = useI18n();
  const { login } = useStore();
  const toast = useToast();
  const [role, setRole] = useState<Role>("user");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caps, setCaps] = useState(false);
  const [shake, setShake] = useState(0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    window.setTimeout(() => {
      const r = login(username, password, role, remember);
      setBusy(false);
      if (r.ok) {
        toast(f(t.toast.welcome, { name: r.user.name }));
        return;
      }
      setShake((s) => s + 1);
      if (r.reason === "role") setError(f(t.login.errorRole, { role: t.roles[r.role!] }));
      else if (r.reason === "inactive") setError(t.login.errorInactive);
      else setError(t.login.errorInvalid);
    }, 380);
  };

  const fillDemo = () => {
    setUsername(DEMO_ACCOUNTS.admin.username);
    setPassword(DEMO_ACCOUNTS.admin.password);
    setError(null);
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      {/* left: product story */}
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface-2 lg:flex lg:flex-col">
        <div className="flex items-center gap-3 px-10 pt-9">
          <Logo size={30} />
          <div className="leading-tight">
            <div className="text-[16px] font-semibold">PROGNOVA</div>
            <div className="text-[12px] text-ink-3">{t.app.tagline}</div>
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-center px-10 pb-6">
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink xl:text-[34px]"
          >
            {t.login.heroTitle}
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.6 }} className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-ink-3">
            {t.login.heroBody}
          </motion.p>
          <div className="panel mt-9 max-w-[620px] p-5">
            <div className="mb-2 flex items-center justify-between text-[13px] text-ink-3">
              <span className="font-medium text-ink-2">{t.login.chartCaption}</span>
              <span className="num">n = {int(cohort.n)}</span>
            </div>
            <HeroChart />
          </div>
          <div className="mt-7 grid max-w-[620px] grid-cols-3 divide-x divide-[var(--border)]">
            {[
              { v: cohort.n, l: t.login.factPatients },
              { v: cohort.types, l: t.login.factTypes },
              { v: 3, l: t.login.factModels },
            ].map((x) => (
              <div key={x.l} className="px-5 first:pl-0">
                <div className="num text-[24px] font-semibold text-ink">{int(x.v)}</div>
                <div className="mt-0.5 text-[13px] text-ink-3">{x.l}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="px-10 pb-7 text-[12px] leading-relaxed text-ink-4">{t.app.disclaimer}</div>
      </aside>

      {/* right: form */}
      <main className="relative flex flex-col">
        <div className="flex items-center justify-between px-5 pt-5 sm:px-8">
          <div className="flex items-center gap-2 lg:invisible">
            <Logo size={28} />
            <span className="text-[15px] font-semibold">PROGNOVA</span>
          </div>
          <LangThemeBar />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-[400px]">
            <h2 className="text-[28px] font-semibold tracking-[-0.03em]">{t.login.title}</h2>
            <p className="mt-1 text-[14px] text-ink-3">{role === "admin" ? t.login.subtitleAdmin : t.login.subtitle}</p>

            <Segmented<Role>
              className="mt-6 grid w-full grid-cols-3"
              value={role}
              onChange={(r) => {
                setRole(r);
                setError(null);
              }}
              options={[
                { value: "user", label: t.login.roleUser, icon: <Stethoscope size={15} /> },
                { value: "patient", label: t.login.rolePatient, icon: <User size={15} /> },
                { value: "admin", label: t.login.roleAdmin, icon: <ShieldCheck size={15} /> },
              ]}
            />

            <motion.form key={shake} onSubmit={submit} animate={shake ? { x: [0, -8, 7, -5, 3, 0] } : undefined} transition={{ duration: 0.4 }} className="mt-5 grid gap-4">
              <div className="grid gap-1.5">
                <label htmlFor="u" className="text-[13px] font-medium text-ink-2">
                  {t.login.username}
                </label>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
                  <input id="u" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} className={cn(inputCls, "h-11 pl-9")} required />
                </div>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="p" className="text-[13px] font-medium text-ink-2">
                  {t.login.password}
                </label>
                <div className="relative">
                  <LockSimple size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
                  <input
                    id="p"
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
                    className={cn(inputCls, "h-11 pl-9 pr-11")}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-3 hover:bg-surface-2"
                    aria-label={show ? t.login.hide : t.login.show}
                  >
                    {show ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {caps && <span className="text-[12px] text-warn">{t.login.capsLock}</span>}
              </div>
              <Checkbox checked={remember} onChange={setRemember} label={t.login.remember} />
              <AnimatePresence>
                {error && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="flex items-start gap-2 rounded-[8px] bg-critical-soft px-3 py-2.5 text-[13px] text-critical">
                      <WarningCircle size={16} className="mt-px shrink-0" />
                      {error}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
                {busy ? <CircleNotch size={17} className="animate-spin" /> : null}
                {busy ? t.login.submitting : t.login.submit}
                {!busy && <ArrowRight size={16} />}
              </Button>
            </motion.form>

            <div className="mt-5 border-t border-line pt-4 text-[13px] leading-relaxed text-ink-3">
              {role === "admin" ? (
                <>
                  {t.login.adminHint}{" "}
                  <button type="button" onClick={fillDemo} className="font-medium text-accent hover:underline">
                    {t.login.demoFill}
                  </button>
                </>
              ) : (
                t.login.signupHint
              )}
            </div>
            <p className="mt-6 text-[12px] leading-relaxed text-ink-4 lg:hidden">{t.app.disclaimer}</p>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
