import { Button, Card, Input, PageHero } from "@/components/site-shell";

export default function AddContentPage() {
  return (
    <main>
      <PageHero
        eyebrow="Add content"
        title="Capture fresh study material right after class."
        description="Log a Mandarin sentence with the accepted English meaning or a new vocab word with translation and example context."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Add a sentence" description="Store one lesson sentence and its accepted English meaning.">
          <form className="mt-4 space-y-4">
            <Input multiline placeholder="Mandarin sentence..." />
            <Input multiline placeholder="Accepted English translation..." />
            <Button variant="primary">Save sentence</Button>
          </form>
        </Card>

        <Card title="Add a vocabulary word" description="Save the word, translation, and optional example sentence.">
          <form className="mt-4 space-y-4">
            <Input placeholder="English word..." />
            <Input placeholder="Translation..." />
            <Input multiline placeholder="Example sentence (optional)..." />
            <Button variant="accent">Save word</Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
