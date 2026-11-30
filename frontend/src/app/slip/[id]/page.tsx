import { Suspense } from "react";
import { SlipView } from "./SlipView";

export default function SlipPage({ params }: PageProps<"/slip/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted">Loading slip…</p>}>
      <SlipView params={params} />
    </Suspense>
  );
}
