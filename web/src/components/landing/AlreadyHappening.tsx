import { Reveal } from "@/components/site/Reveal";

const LINES = [
  { text: "You can already pay to talk with a chatbot of someone who died.", tone: "text-bone" },
  { text: "Upload a few years of someone's texts and a model will answer in their voice.", tone: "text-ash-200" },
  { text: "The person it imitates usually never agreed to it.", tone: "text-ash-200" },
  { text: "Their family has no way to switch it off.", tone: "text-ember" },
];

export function AlreadyHappening() {
  return (
    <section id="already" className="relative py-32 sm:py-44">
      <div className="container">
        <Reveal>
          <p className="eyebrow">It is already happening</p>
        </Reveal>
        <div className="mt-8 space-y-6 sm:space-y-8">
          {LINES.map((line, i) => (
            <Reveal key={line.text} delay={i * 50}>
              <p className={`max-w-4xl font-display text-display-md ${line.tone}`}>{line.text}</p>
            </Reveal>
          ))}
        </div>
        <Reveal delay={60} className="mt-20 grid gap-8 border-t border-bone/10 pt-10 sm:grid-cols-3">
          {[
            ["Consent has nowhere to live", "There is no shared record an AI company could check before recreating someone."],
            ["A will is not an opt-out", "Refusing today means hoping every company reads, and honours, a line in your will."],
            ["Families get no off switch", "Once a copy is running, the people you trusted cannot make it stop."],
          ].map(([title, body]) => (
            <div key={title}>
              <h3 className="font-sans text-base font-medium text-bone">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ash-200">{body}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
