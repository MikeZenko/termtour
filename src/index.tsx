"use client";

import { memo, useEffect, useRef, useState } from "react";
import { parseAnsi, runCommand, type Demo, type Step } from "./core.js";

export {
  parseAnsi,
  runCommand,
  type Demo,
  type Recording,
  type Result,
  type Step,
} from "./core.js";

export type TerminalProps = {
  demo: Demo;
  title?: string;
  autoStart?: boolean;
  className?: string;
};

const Output = memo(function Output({ text }: { text: string }) {
  return (
    <pre className="tt-output">
      {parseAnsi(text).map((span, i) => (
        <span key={i} style={span.style}>
          {span.text}
        </span>
      ))}
    </pre>
  );
});

type Line = { input: string } | { output: string } | { status: number };
type Playback = { lines: Line[]; pending: readonly Step[]; exitCode: number };

function advance(lines: Line[], steps: readonly Step[], exitCode: number): Playback {
  const next = [...lines];
  for (const [i, step] of steps.entries()) {
    if (!("output" in step)) return { lines: next, pending: steps.slice(i), exitCode };
    if (step.output) next.push(step);
  }
  if (exitCode) next.push({ status: exitCode });
  return { lines: next, pending: [], exitCode };
}

/** Embed a recorded CLI session. Change the React key to start a different demo. */
export function Terminal({ demo, title = "Terminal", autoStart, className = "" }: TerminalProps) {
  const tour = demo.tour ?? Object.keys(demo.commands);
  const first = autoStart && tour[0];
  const [index, setIndex] = useState(first ? 1 : 0);
  const [state, setState] = useState<Playback>(() => {
    if (!first) return { lines: [], pending: [], exitCode: 0 };
    const result = runCommand(first, demo);
    return advance([{ input: first }], result.steps, result.exitCode);
  });
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>(first ? [first] : []);
  const [cursor, setCursor] = useState(0);
  const draft = useRef("");
  const field = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const step = state.pending[0];
  const spinner = step && "spinner" in step ? step : null;
  const question = step && "prompt" in step ? step : null;
  const suggestion = tour[index];

  useEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
    if (!spinner) return;
    const timer = setTimeout(() => {
      setState(advance(state.lines, state.pending.slice(1), state.exitCode));
    }, spinner.ms);
    return () => clearTimeout(timer);
  }, [state, spinner]);

  function reset() {
    setIndex(0);
    setState({ lines: [], pending: [], exitCode: 0 });
    setHistory([]);
    setCursor(0);
    setInput("");
    field.current?.focus();
  }

  function submit(raw: string) {
    if (spinner) return;
    field.current?.focus();
    setInput("");
    setCursor(0);
    if (question) {
      const answer = raw.trim().toLowerCase();
      if (!["y", "yes", "n", "no", ""].includes(answer)) {
        setState({ ...state, lines: [...state.lines, { output: "Please answer y or n." }] });
        return;
      }
      const yes = answer === "y" || answer === "yes";
      const lines = [...state.lines, { output: `${question.prompt} ${yes ? "yes" : "no"}` }];
      setState(
        yes
          ? advance(lines, state.pending.slice(1), state.exitCode)
          : advance(lines, [{ output: question.no ?? "Cancelled." }], 0),
      );
      return;
    }

    const command = raw.trim() || suggestion;
    if (!command) return;
    const result = runCommand(command, demo);
    setHistory((prev) => [...prev, command]);
    if (suggestion && (command === suggestion || result.command === suggestion))
      setIndex(index + 1);
    const lines = result.clear ? [] : [...state.lines, { input: command }];
    setState(advance(lines, result.steps, result.exitCode));
  }

  function moveHistory(delta: number) {
    if (!cursor) draft.current = input;
    const pos = Math.max(0, Math.min(cursor + delta, history.length));
    setCursor(pos);
    setInput(pos ? history[history.length - pos] : draft.current);
  }

  return (
    <section aria-label={title} className={`termtour ${className}`}>
      <div className="tt-bar">
        <strong>
          <span aria-hidden="true">❯_</span> {title}
        </strong>
        <button type="button" disabled={!!step} onClick={() => submit("help")}>
          Help
        </button>
        <button type="button" onClick={reset}>
          Reset
        </button>
      </div>
      <div
        className="tt-screen"
        ref={screen}
        onClick={() => {
          if (!window.getSelection()?.toString()) field.current?.focus();
        }}
      >
        <div role="log" aria-label="Terminal output">
          {state.lines.map((line, i) => {
            if ("output" in line) return <Output text={line.output} key={i} />;
            if ("status" in line)
              return (
                <div className="tt-status" key={i}>
                  Exit code {line.status}
                </div>
              );
            return (
              <div className="tt-command" key={i}>
                <span aria-hidden="true">❯</span> {line.input}
              </div>
            );
          })}
        </div>
        {spinner && (
          <div role="status" className="tt-busy">
            {spinner.spinner}
          </div>
        )}
        {question && <div role="status">{question.prompt} [y/N]</div>}
        <div className="tt-prompt" aria-busy={!!spinner}>
          <span aria-hidden="true">❯</span>
          <input
            ref={field}
            readOnly={!!spinner}
            aria-label={question ? question.prompt : "Command"}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={spinner ? "" : question ? "y / n" : (suggestion ?? "Type help")}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (spinner || event.nativeEvent.isComposing) return;
              if (event.key === "Enter") {
                event.preventDefault();
                submit(input);
              } else if (!question && ["ArrowUp", "ArrowDown"].includes(event.key)) {
                event.preventDefault();
                moveHistory(event.key === "ArrowUp" ? 1 : -1);
              }
            }}
          />
          <button
            type="button"
            aria-label="Submit command"
            disabled={!!spinner}
            onClick={() => submit(input)}
          >
            ↵
          </button>
        </div>
      </div>
      <div className="tt-bottom">
        <span>{tour.length ? `${index} / ${tour.length}` : "Replay"}</span>
        {spinner ? (
          <span>Replaying…</span>
        ) : question ? (
          <>
            <button type="button" onClick={() => submit("n")}>
              No
            </button>
            <button type="button" onClick={() => submit("y")}>
              Yes
            </button>
          </>
        ) : suggestion ? (
          <button type="button" onClick={() => submit(suggestion)} title={suggestion}>
            <span>Run</span> {suggestion}
          </button>
        ) : (
          <button type="button" onClick={reset}>
            Start over
          </button>
        )}
      </div>
    </section>
  );
}
