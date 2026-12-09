import { lazy, Suspense, useEffect } from "react";
import { MotionConfig } from "motion/react";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme";
import { StoreProvider, useStore } from "@/lib/store";
import { RouterProvider, useRouter } from "@/lib/router";
import { ToastProvider } from "@/components/common/toast";
import { Shell } from "@/components/layout/Shell";
import { Logo } from "@/components/common/bits";
import Login from "@/pages/Login";
import Overview from "@/pages/Overview";

const RiskFactors = lazy(() => import("@/pages/RiskFactors"));
const Models = lazy(() => import("@/pages/Models"));
const Shap = lazy(() => import("@/pages/Shap"));
const Predict = lazy(() => import("@/pages/Predict"));
const History = lazy(() => import("@/pages/History"));
const Datasets = lazy(() => import("@/pages/Datasets"));
const Admin = lazy(() => import("@/pages/Admin"));
const About = lazy(() => import("@/pages/About"));

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="flex flex-col items-center gap-3">
        <Logo size={44} pulse />
        <div className="h-0.5 w-24 overflow-hidden rounded-full bg-surface-3">
          <div className="brand-fill h-full w-1/2 animate-[pulse_1s_ease-in-out_infinite]" />
        </div>
      </div>
    </div>
  );
}

function Routes() {
  const { page, go } = useRouter();
  const { me } = useStore();
  useEffect(() => {
    if (page === "admin" && me && me.role !== "admin") go("overview");
    if (me?.role === "patient" && page !== "predict" && page !== "history") go("predict");
  }, [page, me, go]);
  const pages = {
    overview: <Overview />,
    risk: <RiskFactors />,
    models: <Models />,
    shap: <Shap />,
    predict: <Predict />,
    history: <History />,
    datasets: <Datasets />,
    admin: me?.role === "admin" ? <Admin /> : <Overview />,
    about: <About />,
  };
  return (
    <Shell>
      <Suspense fallback={<div className="h-[60vh]" />}>{pages[page]}</Suspense>
    </Shell>
  );
}

function Gate() {
  const { ready, me } = useStore();
  const { t } = useI18n();
  useEffect(() => {
    document.title = `PROGNOVA · ${t.app.tagline}`;
  }, [t]);
  if (!ready) return <Splash />;
  if (!me) return <Login />;
  return (
    <RouterProvider>
      <Routes />
    </RouterProvider>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <I18nProvider>
          <StoreProvider>
            <ToastProvider>
              <Gate />
            </ToastProvider>
          </StoreProvider>
        </I18nProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
