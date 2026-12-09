import { Moon, Sun } from "@phosphor-icons/react";
import { useI18n, LANGS } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Segmented } from "@/components/ui/primitives";

/** Compact language + theme switcher used outside the shell (login page). */
export function LangThemeBar() {
  const { lang, setLang, t } = useI18n();
  const { resolved, toggle } = useTheme();
  return (
    <div className="flex items-center gap-2">
      <Segmented size="sm" value={lang} onChange={setLang} options={LANGS.map((l) => ({ value: l.code, label: l.short }))} layoutId="login-lang" />
      <button onClick={toggle} className="grid size-8 place-items-center rounded-[8px] border border-line bg-surface text-ink-2 hover:bg-surface-2" aria-label={t.topbar.theme}>
        {resolved === "dark" ? <Moon size={16} /> : <Sun size={16} />}
      </button>
    </div>
  );
}
