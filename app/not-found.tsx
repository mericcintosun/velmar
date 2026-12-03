import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-24">
      <h1 className="text-4xl font-semibold md:text-5xl">Velmar has no page here</h1>
      <p className="max-w-[68ch] text-lg leading-relaxed">
        Room links look like /forecast/owner--repo--12. Check the link, or start from the home page.
      </p>
      <Button asChild variant="outline">
        <Link href="/">Back to Velmar</Link>
      </Button>
    </div>
  );
}
