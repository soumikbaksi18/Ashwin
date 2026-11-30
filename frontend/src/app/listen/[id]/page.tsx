import { Suspense } from "react";
import { ListenView } from "./ListenView";

export default function ListenPage({ params }: PageProps<"/listen/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted">Loading…</p>}>
      <ListenView params={params} />
    </Suspense>
  );
}
