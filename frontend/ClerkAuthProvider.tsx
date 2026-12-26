import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";

// Brand Clerk here once: it styles sign-in, sign-up and the user menu (light clinical theme).
const appearance = {
  variables: {
    colorPrimary: "#0284C7",
    colorBackground: "#FFFFFF",
    colorText: "#0F172A",
    colorInput: "#0F172A",
    colorBorder: "#E2E8F0",
    borderRadius: "0.5rem",
    fontFamily: "'IBM Plex Sans', sans-serif",
  },
};

type ClerkConfig = { enabled: boolean; publishable_key: string; proxy_url: string };

// Starts Clerk from the backend's runtime config (relative /api — same origin via the Vite
// proxy in dev and single-origin in prod), so deploy's live keys need no rebuild.
// Must render inside <BrowserRouter> so Clerk navigates without reloading.
export default function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ClerkConfig | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  // Retries while the backend restarts (e.g. right after provisioning): the app's
  // Clerk components crash if they ever render without <ClerkProvider>.
  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0): Promise<void> => {
      try {
        const res = await fetch("/api/clerk/config");
        const cfg = (await res.json()) as ClerkConfig;
        if (cfg.enabled) return cancelled || setConfig(cfg);
      } catch {
        // backend not up yet — retry below
      }
      if (cancelled) return;
      if (attempt >= 20) return setUnavailable(true);
      setTimeout(() => {
        void load(attempt + 1);
      }, 1500);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable)
    return (
      <p style={{ padding: 24 }}>Sign-in is unavailable right now. Refresh the page to try again.</p>
    );
  if (!config) return null;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      routerPush={(to: string) => {
        navigate(to);
      }}
      routerReplace={(to: string) => {
        navigate(to, { replace: true });
      }}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
