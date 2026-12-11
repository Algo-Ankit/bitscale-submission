"use client";

import { useState } from "react";

interface Props {
  questions: string[];
  onAnswer(answers: { question: string; answer: string }[]): void;
}

export function ClarifyBox({ questions, onAnswer }: Props) {
  const [answers, setAnswers] = useState(() => questions.map(() => ""));

  return (
    <form
      className="animate-fade-up rounded-2xl border-2 border-marigold/80 bg-paper p-6 shadow-[0_10px_30px_rgb(26_40_54/0.07)]"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer(questions.map((question, i) => ({ question, answer: answers[i] })));
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Quick clarification</p>
      <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">A quick question before I plan</h2>
      {questions.map((question, i) => (
        <label key={question} className="mt-4 block">
          <span className="text-sm font-medium text-ink">{question}</span>
          <input
            required
            value={answers[i]}
            placeholder="Type your answer…"
            onChange={(event) => setAnswers(answers.map((a, j) => (j === i ? event.target.value : a)))}
            className="mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-sm placeholder:text-ink-soft/45 transition-colors hover:border-ink/30 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-marigold/50"
          />
        </label>
      ))}
      <button
        type="submit"
        className="mt-5 rounded-full bg-ink px-6 py-2.5 font-display text-sm font-semibold text-white shadow-xs transition-all hover:bg-ink/90 active:scale-[0.99]"
      >
        Answer and plan
      </button>
    </form>
  );
}
