import { type CSSProperties, Fragment } from "react";

export function RiseWords({ text, delay = 0 }: { text: string; delay?: number }) {
  return text.split(" ").map((word, i) => (
    <Fragment key={`${word}-${i}`}>
      <span className="animate-rise inline-block [--rise:0.35em]" style={{ "--delay": `${delay + i * 50}ms` } as CSSProperties}>
        {word}
      </span>{" "}
    </Fragment>
  ));
}
