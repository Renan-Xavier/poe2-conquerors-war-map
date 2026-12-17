import { OverlayView } from "@/components/OverlayView";
import { parseOverlayConfig } from "@/lib/overlay";

interface OverlayPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function OverlayPage({ searchParams }: OverlayPageProps) {
  const params = await searchParams;
  const config = parseOverlayConfig(params);

  return (
    <main className="min-h-screen w-screen overflow-hidden bg-transparent p-0">
      <OverlayView config={config} />
    </main>
  );
}
