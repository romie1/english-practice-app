import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Skill } from "@/generated/prisma/enums";
import {
  buildImportPlan,
  resolveTargets,
  type ExistingQuestion,
  type IncomingRow,
} from "@/lib/import-diff";
import { hashQuestionContent, validateQuestionContent } from "@/lib/question-content";

/** A valid row, in the shape `toValidatorInput` hands over. */
function raw(overrides: Record<string, string> = {}) {
  return {
    id: "Q-001",
    targetId: "T-001",
    targetLabel: "a bunch of",
    skill: "Phrase",
    type: "Production",
    prompt: "我今天有一堆事情要做。",
    answer: "I have a bunch of things to do today.",
    acceptedAnswers: "",
    choiceA: "",
    choiceB: "",
    choiceC: "",
    choiceD: "",
    correctOption: "",
    hint: "",
    explanation: "",
    noteTitle: "",
    noteUrl: "",
    relatedNoteTitle: "",
    relatedNoteUrl: "",
    dateAdded: "2026-08-28",
    ...overrides,
  };
}

function incoming(...inputs: Array<Record<string, string>>): IncomingRow[] {
  return inputs.map((input, index) => ({ rowNumber: index + 1, input }));
}

/** What the database would hold after importing this row, for an Unchanged comparison. */
function stored(input: Record<string, string>): ExistingQuestion {
  const { content } = validateQuestionContent(input);
  assert.ok(content, "fixture must be valid");
  return {
    id: content.id,
    contentHash: hashQuestionContent(content),
    targetId: content.targetId,
  };
}

function existing(...rows: ExistingQuestion[]) {
  return new Map<string, ExistingQuestion>(rows.map((row) => [row.id, row]));
}

const NOTHING_STORED = new Map<string, ExistingQuestion>();

function contentsOf(plan: ReturnType<typeof buildImportPlan>) {
  return plan.rows.flatMap((row) => (row.content ? [row.content] : []));
}

describe("buildImportPlan — classification", () => {
  it("adds a row the database has never seen", () => {
    const plan = buildImportPlan(incoming(raw()), NOTHING_STORED);
    assert.equal(plan.rows[0].status, "new");
    assert.equal(plan.writeCount, 1);
  });

  it("writes nothing for a row that is already stored verbatim", () => {
    const row = raw();
    const plan = buildImportPlan(incoming(row), existing(stored(row)));
    assert.equal(plan.rows[0].status, "unchanged");
    assert.equal(plan.writeCount, 0, "a re-export of the whole bank must not rewrite it");
  });

  it("updates a stored row whose content has changed", () => {
    const plan = buildImportPlan(
      incoming(raw({ answer: "I have loads of things to do today." })),
      existing(stored(raw()))
    );
    assert.equal(plan.rows[0].status, "updated");
  });

  it("reports a question moving to another Target, and why that matters", () => {
    const plan = buildImportPlan(
      incoming(raw({ targetId: "T-002" })),
      existing(stored(raw()))
    );
    const [row] = plan.rows;
    assert.equal(row.status, "updated");
    assert.deepEqual(row.targetIdChange, { from: "T-001", to: "T-002" });
    assert.match(row.notes.join(" "), /starts its own schedule/);
  });

  it("fails a row that is missing a required field, naming the field", () => {
    const plan = buildImportPlan(incoming(raw({ answer: "" })), NOTHING_STORED);
    const [row] = plan.rows;
    assert.equal(row.status, "error");
    assert.deepEqual(
      row.errors.map((error) => error.field),
      ["Answer"]
    );
    assert.equal(row.content, undefined, "an invalid row must never reach the writer");
  });

  it("counts every row exactly once", () => {
    const plan = buildImportPlan(
      incoming(raw(), raw({ id: "Q-002" }), raw({ id: "Q-003", answer: "" })),
      existing(stored(raw()))
    );
    const total = Object.values(plan.counts).reduce((sum, count) => sum + count, 0);
    assert.equal(total, plan.rows.length);
    assert.deepEqual(plan.counts, { new: 1, updated: 0, unchanged: 1, skipped: 0, error: 1 });
  });
});

describe("buildImportPlan — what counts as the same question", () => {
  // The identity rule: ID, Question and Answer must all match exactly. Anything less is a
  // question in its own right and gets added, because the bank legitimately holds rows that
  // look alike — Choice rows sharing a prompt and a correct answer but offering different
  // distractors — and merging those would silently lose a question.
  it("imports both rows when two IDs carry the same question", () => {
    const plan = buildImportPlan(
      incoming(raw({ id: "Q-001" }), raw({ id: "Q-002" })),
      NOTHING_STORED
    );
    assert.deepEqual(
      plan.rows.map((row) => row.status),
      ["new", "new"]
    );
    assert.equal(plan.writeCount, 2);
  });

  it("imports both Choice rows that differ only in their distractors", () => {
    const choice = (overrides: Record<string, string>) =>
      raw({
        type: "Choice",
        prompt: "Choose the correct sentence.",
        answer: "I replaced regular milk with oat milk.",
        choiceA: "I replaced oat milk for regular milk.",
        correctOption: "B",
        choiceB: "I replaced regular milk with oat milk.",
        ...overrides,
      });

    const plan = buildImportPlan(
      incoming(
        choice({ id: "Q-001", choiceC: "I substituted regular milk with oat milk." }),
        choice({ id: "Q-002", choiceC: "I substituted regular milk for oat milk." })
      ),
      NOTHING_STORED
    );
    assert.deepEqual(
      plan.rows.map((row) => row.status),
      ["new", "new"]
    );
  });

  it("keeps one copy when a file lists the identical question twice under one ID", () => {
    const plan = buildImportPlan(
      incoming(raw({ dateAdded: "2026-08-27" }), raw({ dateAdded: "2026-08-28" })),
      NOTHING_STORED
    );
    assert.deepEqual(
      plan.rows.map((row) => row.status),
      ["skipped", "new"],
      "the later entry supersedes the earlier one"
    );
    assert.match(plan.rows[0].notes.join(" "), /Row 2 has the same ID, Question and Answer/);
    assert.equal(plan.writeCount, 1, "skipping both would lose the question outright");
  });

  it("prefers the fuller copy when two copies share a date", () => {
    const plan = buildImportPlan(
      incoming(raw(), raw({ explanation: "a bunch of 在口語中可表示「一堆、很多」。" })),
      NOTHING_STORED
    );
    assert.deepEqual(
      plan.rows.map((row) => row.status),
      ["skipped", "new"]
    );
  });

  it("refuses both rows when one ID is claimed by two different questions", () => {
    const plan = buildImportPlan(
      incoming(raw(), raw({ answer: "I am busy today." })),
      NOTHING_STORED
    );
    assert.deepEqual(
      plan.rows.map((row) => row.status),
      ["skipped", "skipped"],
      "importing either would be a guess about which one is meant"
    );
    for (const row of plan.rows) {
      assert.match(row.notes.join(" "), /with a different Question or Answer/);
    }
  });

  it("decides the same way however the rows are ordered", () => {
    const rows = [raw({ dateAdded: "2026-08-27" }), raw({ dateAdded: "2026-08-28" })];
    const forward = buildImportPlan(incoming(...rows), NOTHING_STORED);
    const backward = buildImportPlan(incoming(...[...rows].reverse()), NOTHING_STORED);
    const keptDate = (plan: typeof forward) =>
      plan.rows.find((row) => row.status === "new")?.content?.dateAdded.toISOString();
    assert.equal(keptDate(forward), keptDate(backward));
  });
});

describe("resolveTargets", () => {
  const content = (overrides: Record<string, string>) => {
    const { content } = validateQuestionContent(raw(overrides));
    assert.ok(content);
    return content;
  };

  it("stores the label most rows agree on", () => {
    const resolved = resolveTargets([
      content({ id: "Q-001", targetLabel: "out of the loop" }),
      content({ id: "Q-002", targetLabel: "out of the loop" }),
      content({ id: "Q-003", targetLabel: "out of the loop vs. out of touch" }),
    ]);
    assert.equal(resolved.get("T-001")?.label, "out of the loop");
  });

  it("falls back to the earliest-dated row when no label is more common", () => {
    const resolved = resolveTargets([
      content({ id: "Q-001", targetLabel: "zebra", dateAdded: "2026-02-01" }),
      content({ id: "Q-002", targetLabel: "alpha", dateAdded: "2026-01-01" }),
    ]);
    assert.equal(resolved.get("T-001")?.label, "alpha", "not alphabetical, and not last-wins");
  });

  it("carries the skill through", () => {
    const resolved = resolveTargets([content({ skill: "Grammar" })]);
    assert.equal(resolved.get("T-001")?.skill, Skill.GRAMMAR);
  });
});

describe("buildImportPlan — Target labels", () => {
  it("flags a Target labelled several ways and names the label it will store", () => {
    const plan = buildImportPlan(
      incoming(
        raw({ id: "Q-001", targetLabel: "second conditional" }),
        raw({ id: "Q-002", targetLabel: "second conditional" }),
        raw({ id: "Q-003", targetLabel: "2型：If + were, would + V" })
      ),
      NOTHING_STORED
    );

    for (const row of plan.rows) {
      assert.match(
        row.notes.join(" "),
        /Target T-001 is labelled 2 different ways in this file; it will be stored as "second conditional"\./
      );
    }
    assert.equal(
      resolveTargets(contentsOf(plan)).get("T-001")?.label,
      "second conditional",
      "the note must name the label the writer actually uses"
    );
  });

  it("says nothing when every row agrees", () => {
    const plan = buildImportPlan(incoming(raw(), raw({ id: "Q-002" })), NOTHING_STORED);
    for (const row of plan.rows) assert.deepEqual(row.notes, []);
  });

  it("gives a superseded copy no say in the label", () => {
    const plan = buildImportPlan(
      incoming(
        raw({ dateAdded: "2026-08-27", targetLabel: "stale label" }),
        raw({ dateAdded: "2026-08-28", targetLabel: "kept label" })
      ),
      NOTHING_STORED
    );
    assert.equal(resolveTargets(contentsOf(plan)).get("T-001")?.label, "kept label");
    assert.deepEqual(
      plan.rows[1].notes,
      [],
      "one question listed twice is not a labelling disagreement"
    );
  });
});
