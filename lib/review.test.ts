import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AttemptResult, TargetStatus } from "@/generated/prisma/enums";
import {
  acceptedForms,
  applyHintPenalty,
  gradeChoiceAnswer,
  gradeTypedAnswer,
  intervalDaysForStage,
  MAINTENANCE_STAGE,
  nextTargetState,
  normalizeAnswer,
  type TargetReviewState,
  type VariationCoverage,
} from "@/lib/review";

// A fixed clock, so due dates are asserted rather than approximated. The module adds days
// with setDate, which respects local time and DST, so expectations are built the same way.
const NOW = new Date("2026-03-01T09:00:00Z");

function daysFrom(now: Date, days: number) {
  const next = new Date(now);
  next.setDate(next.getDate() + days);
  return next;
}

function state(overrides: Partial<TargetReviewState> = {}): TargetReviewState {
  return { stage: 0, streak: 0, status: TargetStatus.NEW, ...overrides };
}

const coverage = (distinctCorrect: number, total: number): VariationCoverage => ({
  distinctCorrect,
  total,
});

describe("intervalDaysForStage", () => {
  it("maps the ladder stages onto their intervals", () => {
    assert.equal(intervalDaysForStage(1), 1);
    assert.equal(intervalDaysForStage(2), 3);
    assert.equal(intervalDaysForStage(3), 7);
    assert.equal(intervalDaysForStage(4), 14);
    assert.equal(intervalDaysForStage(5), 30);
    assert.equal(intervalDaysForStage(6), 60);
  });

  it("clamps out-of-range stages instead of returning undefined", () => {
    assert.equal(intervalDaysForStage(0), 1, "stage 0 means never reviewed, not a 0-day gap");
    assert.equal(intervalDaysForStage(-3), 1);
    assert.equal(intervalDaysForStage(99), 60);
  });
});

describe("nextTargetState", () => {
  it("advances one stage per Correct and schedules by the new stage", () => {
    const next = nextTargetState(
      state({ stage: 2, streak: 1, status: TargetStatus.LEARNING }),
      AttemptResult.CORRECT,
      coverage(1, 4),
      NOW
    );
    assert.equal(next.stage, 3);
    assert.equal(next.streak, 2);
    assert.equal(next.status, TargetStatus.LEARNING);
    assert.deepEqual(next.nextDueAt, daysFrom(NOW, 7));
  });

  it("holds the stage and the streak on Almost, and comes back tomorrow", () => {
    const next = nextTargetState(
      state({ stage: 4, streak: 3, status: TargetStatus.LEARNING }),
      AttemptResult.ALMOST,
      coverage(2, 4),
      NOW
    );
    assert.equal(next.stage, 4, "Almost must never advance the ladder");
    assert.equal(next.streak, 3, "Almost freezes the streak rather than clearing it");
    assert.deepEqual(next.nextDueAt, daysFrom(NOW, 1));
  });

  it("starts a never-reviewed Target learning on an Almost", () => {
    const next = nextTargetState(state(), AttemptResult.ALMOST, coverage(0, 2), NOW);
    assert.equal(next.stage, 1);
    assert.equal(next.status, TargetStatus.LEARNING);
  });

  it("resets to the bottom of the ladder on Incorrect", () => {
    const next = nextTargetState(
      state({ stage: 5, streak: 4, status: TargetStatus.LEARNING }),
      AttemptResult.INCORRECT,
      coverage(3, 4),
      NOW
    );
    assert.equal(next.stage, 1);
    assert.equal(next.streak, 0);
    assert.equal(next.status, TargetStatus.LEARNING);
    assert.deepEqual(next.nextDueAt, daysFrom(NOW, 1));
  });

  it("drops a lapsed Mastered Target to Review, not Learning", () => {
    const next = nextTargetState(
      state({ stage: 6, streak: 7, status: TargetStatus.MASTERED }),
      AttemptResult.INCORRECT,
      coverage(3, 4),
      NOW
    );
    assert.equal(next.status, TargetStatus.REVIEW);
  });

  it("keeps a lapsed Target in Review while it climbs back", () => {
    const next = nextTargetState(
      state({ stage: 1, streak: 0, status: TargetStatus.REVIEW }),
      AttemptResult.CORRECT,
      coverage(1, 4),
      NOW
    );
    assert.equal(next.status, TargetStatus.REVIEW);
  });

  it("masters a Target once streak, stage and variation coverage all qualify", () => {
    const next = nextTargetState(
      state({ stage: 4, streak: 4, status: TargetStatus.LEARNING }),
      AttemptResult.CORRECT,
      coverage(3, 5),
      NOW
    );
    assert.equal(next.status, TargetStatus.MASTERED);
    assert.equal(next.stage, MAINTENANCE_STAGE);
    assert.deepEqual(next.nextDueAt, daysFrom(NOW, 60));
  });

  it("withholds mastery when too few variations have ever been right", () => {
    const next = nextTargetState(
      state({ stage: 4, streak: 4, status: TargetStatus.LEARNING }),
      AttemptResult.CORRECT,
      coverage(2, 5),
      NOW
    );
    assert.equal(next.status, TargetStatus.LEARNING);
    assert.equal(next.stage, 5);
  });

  it("lowers the variation requirement for a Target with fewer than three questions", () => {
    const next = nextTargetState(
      state({ stage: 4, streak: 4, status: TargetStatus.LEARNING }),
      AttemptResult.CORRECT,
      coverage(1, 1),
      NOW
    );
    assert.equal(next.status, TargetStatus.MASTERED, "one question means one variation suffices");
  });

  it("never climbs past the maintenance stage", () => {
    const next = nextTargetState(
      state({ stage: 6, streak: 0, status: TargetStatus.REVIEW }),
      AttemptResult.CORRECT,
      coverage(1, 4),
      NOW
    );
    assert.equal(next.stage, MAINTENANCE_STAGE);
  });
});

describe("normalizeAnswer", () => {
  it("ignores case, surrounding punctuation and repeated spaces", () => {
    assert.equal(normalizeAnswer('  "I Have A Bunch  of things."  '), "i have a bunch of things");
  });

  it("folds curly quotes and dash variants onto plain ones", () => {
    assert.equal(normalizeAnswer("it’s a well—known fact"), "it's a well-known fact");
  });

  it("expands contractions that have only one reading", () => {
    assert.equal(normalizeAnswer("I can't go"), "i cannot go");
    assert.equal(normalizeAnswer("They won't stay"), "they will not stay");
    assert.equal(normalizeAnswer("She doesn't know"), "she does not know");
    assert.equal(normalizeAnswer("I'm late"), "i am late");
    assert.equal(normalizeAnswer("We've seen it"), "we have seen it");
    assert.equal(normalizeAnswer("You'll see"), "you will see");
  });
});

describe("acceptedForms", () => {
  it("offers both readings of an ambiguous contraction", () => {
    const forms = acceptedForms("I'd gone by then", []);
    assert.ok(forms.includes("i would gone by then"));
    assert.ok(forms.includes("i had gone by then"));
  });

  it("includes every alternate answer", () => {
    const forms = acceptedForms("I substituted oat milk for regular milk", [
      "I substituted oat milk for milk",
    ]);
    assert.ok(forms.includes("i substituted oat milk for regular milk"));
    assert.ok(forms.includes("i substituted oat milk for milk"));
  });
});

describe("gradeTypedAnswer", () => {
  const ANSWER = "I have a bunch of things to do today.";

  it("awards Correct only on an exact accepted form", () => {
    const grade = gradeTypedAnswer("i have a bunch of things to do today", ANSWER, []);
    assert.equal(grade.result, AttemptResult.CORRECT);
    assert.equal(grade.note, null);
  });

  it("accepts a contracted answer against an expanded one", () => {
    const grade = gradeTypedAnswer("I'd have gone", "I would have gone.", []);
    assert.equal(grade.result, AttemptResult.CORRECT);
  });

  it("accepts a listed alternate", () => {
    const grade = gradeTypedAnswer("I substituted oat milk for milk", "I substituted oat milk for regular milk.", [
      "I substituted oat milk for milk",
    ]);
    assert.equal(grade.result, AttemptResult.CORRECT);
  });

  it("calls an article-only difference out as such", () => {
    const grade = gradeTypedAnswer("I have bunch of things to do today", ANSWER, []);
    assert.equal(grade.result, AttemptResult.ALMOST);
    assert.equal(grade.note, "Only the articles or punctuation differ.");
  });

  it("forgives a spelling slip without awarding Correct", () => {
    const grade = gradeTypedAnswer("I have a bunch of thinks to do today", ANSWER, []);
    assert.equal(grade.result, AttemptResult.ALMOST);
    assert.equal(grade.note, "A spelling slip — otherwise this matched.");
  });

  it("refuses an answer that is merely in the right area", () => {
    const grade = gradeTypedAnswer("I am busy today", ANSWER, []);
    assert.equal(grade.result, AttemptResult.INCORRECT);
  });

  it("marks an empty answer Incorrect rather than crediting an empty match", () => {
    assert.equal(gradeTypedAnswer("   ", ANSWER, []).result, AttemptResult.INCORRECT);
    assert.equal(gradeTypedAnswer("   ", "正式推行", []).result, AttemptResult.INCORRECT);
  });

  describe("Chinese answers", () => {
    const HAN = "正式推行／建立";

    it("accepts an exact answer, ignoring decorative punctuation", () => {
      assert.equal(gradeTypedAnswer("正式推行／建立。", HAN, []).result, AttemptResult.CORRECT);
    });

    it("treats a partial answer as Almost", () => {
      const grade = gradeTypedAnswer("正式推行", HAN, []);
      assert.equal(grade.result, AttemptResult.ALMOST);
      assert.equal(grade.note, "Part of the meaning — compare it with the full answer.");
    });

    it("never forgives a substituted character, however close", () => {
      const grade = gradeTypedAnswer("構成威協", "構成威脅", []);
      assert.equal(
        grade.result,
        AttemptResult.INCORRECT,
        "one character is a whole morpheme — edit distance must not apply here"
      );
    });
  });
});

describe("gradeChoiceAnswer", () => {
  it("compares the option letter, ignoring case and padding", () => {
    assert.equal(gradeChoiceAnswer(" b ", "B"), AttemptResult.CORRECT);
    assert.equal(gradeChoiceAnswer("c", "B"), AttemptResult.INCORRECT);
  });

  it("cannot credit a question with no stored correct option", () => {
    assert.equal(gradeChoiceAnswer("A", null), AttemptResult.INCORRECT);
    assert.equal(gradeChoiceAnswer("A", ""), AttemptResult.INCORRECT);
  });
});

describe("applyHintPenalty", () => {
  it("caps a hinted Correct at Almost", () => {
    assert.equal(applyHintPenalty(AttemptResult.CORRECT, true), AttemptResult.ALMOST);
  });

  it("leaves everything else alone", () => {
    assert.equal(applyHintPenalty(AttemptResult.CORRECT, false), AttemptResult.CORRECT);
    assert.equal(applyHintPenalty(AttemptResult.ALMOST, true), AttemptResult.ALMOST);
    assert.equal(applyHintPenalty(AttemptResult.INCORRECT, true), AttemptResult.INCORRECT);
  });
});

describe("the n't contraction family", () => {
  // Regression: /\bn't\b/ never matched, because the "n" of "doesn't" is not at a word
  // boundary. Every one of these scored Almost ("a spelling slip") instead of Correct, which
  // holds the Target's stage and quietly blocks mastery.
  const CASES: Array<[string, string]> = [
    ["She doesn't know", "she does not know"],
    ["They don't agree", "they do not agree"],
    ["I didn't see it", "i did not see it"],
    ["It isn't ready", "it is not ready"],
    ["We weren't invited", "we were not invited"],
    ["He hasn't arrived", "he has not arrived"],
    ["You shouldn't worry", "you should not worry"],
    ["I couldn't tell", "i could not tell"],
  ];

  for (const [given, expected] of CASES) {
    it(`expands ${given.split(" ")[1]}`, () => {
      assert.equal(normalizeAnswer(given), expected);
      assert.equal(
        gradeTypedAnswer(given, expected, []).result,
        AttemptResult.CORRECT,
        "an expanded answer must be Correct, not a spelling slip"
      );
    });
  }

  it("still expands can't and won't to their irregular forms", () => {
    assert.equal(normalizeAnswer("I can't go"), "i cannot go");
    assert.equal(normalizeAnswer("They won't stay"), "they will not stay");
  });
});
