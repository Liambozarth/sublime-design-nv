import type { Metadata } from "next";
import SearchResults from "@/components/gallery/SearchResults";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search | Sublime Design NV",
  description:
    "Search real custom woodwork projects by style, material, room, or neighborhood. AI-powered semantic search over our full portfolio.",
};

type Props = {
  searchParams: { q?: string };
};

export default function SearchPage({ searchParams }: Props) {
  const initialQuery = (searchParams?.q ?? "").toString();

  return (
    <main className="bg-white px-4 pb-20 pt-24 md:px-8">
      <section className="mx-auto max-w-5xl">
        <p className="font-ui text-sm uppercase tracking-widest text-red">Search</p>
        <h1 className="mt-3 text-4xl text-charcoal md:text-5xl">
          Find the look you want
        </h1>
        <p className="mt-4 max-w-3xl text-base text-gray-mid">
          Describe what you&apos;re picturing — a style, a material, a room, a neighborhood.
          Our AI understands meaning, not just exact words.
        </p>

        <SearchResults initialQuery={initialQuery} />
      </section>
    </main>
  );
}
