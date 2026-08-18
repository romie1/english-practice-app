export type ReviewBox = "weekly" | "review" | "monthly" | "mastered";

export type SentenceItem = {
  id: string;
  mandarin: string;
  acceptedTranslations: string[];
  box: ReviewBox;
  streak: number;
  nextDue: string;
  difficulty: string;
};

export type VocabWord = {
  id: string;
  english: string;
  translation: string;
  example: string;
  box: ReviewBox;
  streak: number;
  nextDue: string;
};

export const sentenceDeck: SentenceItem[] = [
  {
    id: "s-1",
    mandarin: "我昨天晚上很累，所以早早睡了。",
    acceptedTranslations: ["I was very tired last night, so I went to bed early."],
    box: "weekly",
    streak: 0,
    nextDue: "2026-08-17",
    difficulty: "A2",
  },
  {
    id: "s-2",
    mandarin: "如果你有空，我们一起去看电影吧。",
    acceptedTranslations: ["If you have time, let's go watch a movie together."],
    box: "review",
    streak: 1,
    nextDue: "2026-08-20",
    difficulty: "A2",
  },
  {
    id: "s-3",
    mandarin: "这个项目需要比原计划多花两周。",
    acceptedTranslations: ["This project needs two more weeks than originally planned."],
    box: "monthly",
    streak: 2,
    nextDue: "2026-08-28",
    difficulty: "B1",
  },
];

export const vocabDeck: VocabWord[] = [
  {
    id: "v-1",
    english: "anxious",
    translation: "焦虑的",
    example: "She felt anxious before the speaking test.",
    box: "weekly",
    streak: 0,
    nextDue: "2026-08-17",
  },
  {
    id: "v-2",
    english: "consistent",
    translation: "一致的；持续的",
    example: "Consistent practice leads to steady progress.",
    box: "review",
    streak: 1,
    nextDue: "2026-08-22",
  },
  {
    id: "v-3",
    english: "essential",
    translation: "必要的；至关重要的",
    example: "Water is essential for life.",
    box: "monthly",
    streak: 2,
    nextDue: "2026-08-30",
  },
];

export const reviewBoxLabels: Record<ReviewBox, string> = {
  weekly: "Weekly",
  review: "Review",
  monthly: "Monthly",
  mastered: "Mastered",
};
