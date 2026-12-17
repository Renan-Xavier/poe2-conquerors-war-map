import { Suspense } from "react";
import { WarDashboard } from "@/components/WarDashboard";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0a0b0e] font-display text-sm tracking-widest text-[#c89b3c]">
          LOADING ATLAS WAR TELEMETRY...
        </div>
      }
    >
      <WarDashboard />
    </Suspense>
  );
}
