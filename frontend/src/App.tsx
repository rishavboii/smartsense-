import { Navigate, Route, Routes } from "react-router-dom";
import { Show } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { AuthBridge } from "@/components/AuthBridge";
import AppShell from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";
import Home from "@/pages/Home";
import Patients from "@/pages/Patients";
import PatientDetail from "@/pages/PatientDetail";
import Devices from "@/pages/Devices";
import Alerts from "@/pages/Alerts";
import Admin from "@/pages/Admin";
import SignInPage from "@/pages/SignIn";
import SignUpPage from "@/pages/SignUp";

// Protected shell: signed-in staff see the app (with the session cache bridge);
// signed-out visitors are routed to Clerk's sign-in page.
function ProtectedArea() {
  return (
    <>
      <Show when="signed-in">
        <AuthBridge>
          <AppShell />
        </AuthBridge>
      </Show>
      <Show when="signed-out">
        <Navigate to="/sign-in" replace />
      </Show>
    </>
  );
}

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <ClerkAuthProvider>
      <Routes>
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route element={<ProtectedArea />}>
          <Route path="/" element={<Home />} />
          <Route path="/patients" element={<Patients />} />
          <Route path="/patients/:id" element={<PatientDetail />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/devices" element={<Devices />} />
          <Route path="/admin" element={<Admin />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </ClerkAuthProvider>
  );
}
