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
      className="rounded-3xl border-2 border-marigold bg-white p-6"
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
            className="mt-1 w-full rounded-xl border border-ink/15 bg-haze/50 px-3 py-2"
          />
        </label>
      ))}
      <button type="submit" className="mt-5 rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
        Answer and plan
      </button>
    </form>
  );
}
