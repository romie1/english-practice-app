import { Card, PageHero } from "@/components/site-shell";

export default function AboutPage() {
  return (
    <main>
      <PageHero
        eyebrow="About"
        title="A practical tool for language retention."
        description="This app is built around the reality that learning English is not just about memorizing vocabulary — it is about using the language in context and revisiting material at the right intervals."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Why this app exists"
          description="It bridges the gap between lesson intake and long-term retention."
        >
          <p className="text-sm leading-7 text-gunmetal-300">
            Many language learners collect useful phrases and words but struggle to retain them because the review rhythm is inconsistent.
            This app turns study sessions into a simple system: add content immediately, review it in the right queue, and keep only what is truly sticking.
          </p>
        </Card>

        <Card
          title="The learning model"
          description="The app uses a box-based review cadence rather than a rigid single schedule."
        >
          <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-gunmetal-300">
            <li>Weekly review for new and recently weak items.</li>
            <li>Two-week review for items that were remembered once.</li>
            <li>Monthly review for stronger material.</li>
            <li>Mastered items are archived once they remain stable over time.</li>
          </ul>
        </Card>
      </div>
    </main>
  );
}
