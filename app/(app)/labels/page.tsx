import { LabelsManager } from "@/components/labels/labels-manager";

export const dynamic = "force-dynamic";

export default function LabelsPage() {
  return (
    <div className="px-5 md:px-10 py-6 md:py-10 max-w-3xl mx-auto space-y-5">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Labels</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Your own topics, such as a holiday, the house or the car. A document
          keeps its profile and can have several labels. Paperfile suggests
          labels; nothing is added until you click.
        </p>
      </header>
      <LabelsManager />
    </div>
  );
}
