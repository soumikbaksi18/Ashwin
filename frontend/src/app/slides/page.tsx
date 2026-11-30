import type { Metadata } from "next";
import { Deck } from "@/components/slides/Deck";

export const metadata: Metadata = {
  title: "Ashwin · pitch deck",
  description: "The problem, our users, what Ashwin depends on, and how we launch it.",
};

export default function SlidesPage() {
  return <Deck />;
}
