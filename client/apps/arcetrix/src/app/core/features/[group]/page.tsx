import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoreFeaturePage } from "@/components/core/CoreFeaturePage";
import { CORE_GROUPS } from "@/content/core";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ group: string }> };

export function generateStaticParams() {
  return CORE_GROUPS.map(({ id }) => ({ group: id }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { group } = await params;
  const feature = CORE_GROUPS.find((item) => item.id === group);
  if (!feature) notFound();
  return pageMetadata({
    title: `${feature.title} | Arcetrix Core`,
    description: `${feature.intro} Part of Arcetrix Core: one workspace for every shop and warehouse.`,
    path: `/core/features/${group}/`,
  });
}

export default async function Page({ params }: Props) {
  const { group } = await params;
  const feature = CORE_GROUPS.find((item) => item.id === group);
  if (!feature) notFound();
  return <CoreFeaturePage group={feature} />;
}
