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
      className="rounded-2xl border-2 border-marigold bg-white p-6 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer(questions.map((question, i) => ({ question, answer: answers[i] })));
      }}
    >
      <h2 className="font-display text-2xl font-semibold">A quick question before I plan</h2>
      {questions.map((question, i) => (
        <label key={question} className="mt-4 block">
          <span>{question}</span>
          <input
            required
            value={answers[i]}
            onChange={(event) => setAnswers(answers.map((a, j) => (j === i ? event.target.value : a)))}
            className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2"
          />
        </label>
      ))}
      <button type="submit" className="mt-5 rounded-full bg-ink px-5 py-2.5 font-semibold text-white hover:bg-ink/90">
        Answer and plan
      </button>
    </form>
  );
}
