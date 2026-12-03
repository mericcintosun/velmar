import Link from "next/link";
import { SceneSlot } from "@/components/scene-slot";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-16">
      <h1 className="text-4xl font-semibold leading-tight md:text-5xl">Velmar has no page here</h1>
      <p className="max-w-[68ch] text-lg leading-relaxed">
        A room link looks like /forecast/owner--repo--12, so check it or go back to the home page.
      </p>
      <Button asChild variant="outline">
        <Link href="/">Back to Velmar</Link>
      </Button>
      <SceneSlot n={6} alt="An empty flag post on a terracotta hill with its split yellow and cream pennant lying on the ground and a dashed trail looping away under a yellow sun" width={720} height={720} className="max-w-xs rounded-md" />
    </div>
  );
}
