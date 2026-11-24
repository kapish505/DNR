import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Hero } from "@/components/landing/Hero";
import { AlreadyHappening } from "@/components/landing/AlreadyHappening";
import { StoryScroll } from "@/components/landing/StoryScroll";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { ForBuilders } from "@/components/landing/ForBuilders";
import { Proof } from "@/components/landing/Proof";
import { FinalCta } from "@/components/landing/FinalCta";

/**
 * The landing page tells one story: Ana's. The product's real state visuals
 * (rules, heartbeat, candles, headstone, séance, revocation) play it out.
 */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <AlreadyHappening />
        <StoryScroll />
        <HowItWorks />
        <ForBuilders />
        <Proof />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
