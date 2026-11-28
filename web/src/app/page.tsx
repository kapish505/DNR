import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Hero } from "@/components/landing/Hero";
import { AlreadyHappening } from "@/components/landing/AlreadyHappening";
import { StoryBook } from "@/components/landing/StoryBook";
import { Stitched } from "@/components/landing/Stitched";
import { ForBuilders } from "@/components/landing/ForBuilders";
import { Proof } from "@/components/landing/Proof";
import { BuiltWith } from "@/components/landing/BuiltWith";
import { FinalCta } from "@/components/landing/FinalCta";

/**
 * The landing page runs as one arc: the question (hero), the problem already happening,
 * Ana's story played out by the product's real state visuals (each chapter says what happens
 * on-chain), the five stitched parts underneath, the one call AI builders make, live proof
 * from the chain, and a last candle to act by.
 */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <AlreadyHappening />
        <StoryBook />
        <Stitched />
        <ForBuilders />
        <Proof />
        <BuiltWith />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
