import type { Metadata } from "next";
import { BrandView } from "@/components/BrandView";
import { SessionKit } from "@/components/SessionKit";
import { findKit, galleryKits } from "@/lib/kits";

type Props = { params: Promise<{ domain: string }> };

export async function generateStaticParams() {
  return (await galleryKits()).map((k) => ({ domain: k.domain }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { domain } = await params;
  const kit = await findKit(domain);
  return { title: kit ? `${kit.name} brand kit · brandkit` : `${domain} · brandkit` };
}

export default async function BrandPage({ params }: Props) {
  const { domain } = await params;
  const kit = await findKit(decodeURIComponent(domain));
  // Kits extracted in this browser session live in sessionStorage (serverless instances don't share disk).
  return kit ? <BrandView kit={kit} /> : <SessionKit domain={decodeURIComponent(domain)} />;
}
