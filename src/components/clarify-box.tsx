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
      className="glass animate-rise p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer(questions.map((question, i) => ({ question, answer: answers[i] })));
      }}
    >
      <p className="text-[13px] font-medium text-muted">One quick question</p>
      <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">A quick question before I plan</h2>
      {questions.map((question, i) => (
        <label key={question} className="mt-4 block">
          <span className="text-sm font-medium text-ink">{question}</span>
          <input
            required
            value={answers[i]}
            placeholder="Type your answer…"
            onChange={(event) => setAnswers(answers.map((a, j) => (j === i ? event.target.value : a)))}
            className="field mt-1.5"
          />
        </label>
      ))}
      <button
        type="submit"
        className="btn btn-primary mt-5"
      >
        Answer and plan
      </button>
    </form>
  );
}
