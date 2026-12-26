import { SignIn } from "@clerk/react";
import { Activity, Radio, Siren, Waves } from "lucide-react";

// Clinical portal sign-in: Clerk owns the form; the branding panel hides below lg so the
// form gets the full width at 375px and in the ~450px preview panel.
export default function SignInPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-[#F8FAFC] p-4">
      <div className="hidden w-full max-w-md lg:block" data-testid="sign-in-branding">
        <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-600 text-white">
              <Activity className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="font-heading text-xl font-bold tracking-tight text-slate-900">SmartSense</p>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Connected Clinical Monitoring
              </p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            Continuous ward monitoring across three device families — sign in to review live telemetry,
            acknowledge alerts and export clinical audit records.
          </p>
          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-sky-600" aria-hidden /> DripSense — IV infusion monitoring
            </li>
            <li className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-teal-600" aria-hidden /> OxygenSense — SpO₂ & O₂ supply
            </li>
            <li className="flex items-center gap-2">
              <Siren className="h-4 w-4 text-violet-600" aria-hidden /> BPSense — blood pressure telemetry
            </li>
          </ul>
        </div>
      </div>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
    </div>
  );
}
 
