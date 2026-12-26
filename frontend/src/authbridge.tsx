import { useLayoutEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { beginSession, configureAuthSession } from "@/lib/session";

// Registers getToken + signOut once (so every api* call sends a Bearer token), wipes the
// react-query cache when the signed-in identity changes, and gates children on the session
// being ready — prevents mount-order 401s and cross-account cache leaks.
export function AuthBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, sessionId, getToken, signOut } = useAuth();
  const [readySession, setReadySession] = useState<typeof sessionId>();
  useLayoutEffect(() => {
    if (!isLoaded) return;
    configureAuthSession({ getToken, signOut: (redirectUrl) => signOut({ redirectUrl }) });
    if (readySession === sessionId) return;
    if (readySession !== undefined) beginSession();
    setReadySession(sessionId);
  }, [isLoaded, sessionId, readySession, getToken, signOut]);
  return isLoaded && sessionId !== undefined && readySession === sessionId ? (
    <>{children}</>
  ) : null;
}
