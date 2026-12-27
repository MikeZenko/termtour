export { parseAnsi } from "./ansi.js";

export type Step =
  { output: string } | { spinner: string; ms: number } | { prompt: string; no?: string };

export type Recording = { steps: readonly Step[]; exitCode?: number };

export type Demo = {
  commands: Readonly<Record<string, string | Recording>>;
  files?: Readonly<Record<string, string>>;
  tour?: readonly string[];
  valueFlags?: readonly string[];
};

export type Result = {
  steps: readonly Step[];
  exitCode: number;
  command?: string;
  clear?: boolean;
};

/** Split arguments with simple quoting. Never expand variables or evaluate shell syntax. */
export function tokenize(line: string): string[] {
  const tokens: string[] = [];
  let part = "";
  let quote = "";
  let started = false;
  for (const char of line) {
    if (!quote && /\s/.test(char)) {
      if (started) tokens.push(part);
      part = "";
      started = false;
      continue;
    }
    started = true;
    if (!quote && (char === '"' || char === "'")) quote = char;
    else if (char === quote) quote = "";
    else part += char;
  }
  if (quote) throw new Error("Unclosed quote");
  if (started) tokens.push(part);
  return tokens;
}

/** Normalize flags for demo lookup. Keep arguments after a literal -- in order. */
function signature(tokens: string[], valueFlags: readonly string[]) {
  const args = [tokens[0]];
  const flags: string[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === "--") {
      args.push(...tokens.slice(i));
      break;
    }
    if (!token.startsWith("-") || token === "-") args.push(token);
    else if (valueFlags.includes(token) && i + 1 < tokens.length) {
      flags.push(`${token}=${tokens[++i]}`);
    } else flags.push(token);
  }
  return JSON.stringify([args, flags.sort()]);
}

function output(text: string, exitCode = 0): Result {
  return { steps: [{ output: text }], exitCode };
}

function listFiles(files: Demo["files"], all: boolean) {
  const entries = new Set<string>();
  for (const path of Object.keys(files ?? {})) {
    if (!all && path.startsWith(".")) continue;
    const slash = path.indexOf("/");
    entries.add(slash < 0 ? path : path.slice(0, slash + 1));
  }
  return [...entries].sort().join("  ");
}

/** Resolve a typed command against a static recording or the demo's virtual files. */
export function runCommand(line: string, demo: Demo): Result {
  const raw = line.trim();
  if (!raw) return { steps: [], exitCode: 0 };
  if (raw === "clear") return { steps: [], exitCode: 0, clear: true };
  const names = Object.keys(demo.commands);
  if (raw === "help") {
    const builtins = demo.files ? "help  clear  ls  cat" : "help  clear";
    return output([...names, "", builtins].join("\n"));
  }
  let tokens: string[];
  try {
    tokens = tokenize(raw);
  } catch {
    return output("Unclosed quote. Type help to list commands.", 2);
  }

  const flags = demo.valueFlags ?? [];
  const wanted = signature(tokens, flags);
  const command = Object.hasOwn(demo.commands, raw)
    ? raw
    : names.find((name) => signature(tokenize(name), flags) === wanted);
  if (command !== undefined) {
    const entry = demo.commands[command];
    const recording = typeof entry === "string" ? output(entry) : entry;
    return { command, steps: recording.steps, exitCode: recording.exitCode ?? 0 };
  }

  const [cmd, ...args] = tokens;
  const files = demo.files;
  if (files && cmd === "ls" && args.every((arg) => ["-a", "-la", "-al"].includes(arg))) {
    return output(listFiles(files, args.length > 0));
  }
  if (files && cmd === "cat") {
    if (!args.length) return output("Usage: cat <file>", 2);
    const missing = args.find((file) => !Object.hasOwn(files, file));
    if (missing !== undefined) return output(`cat: ${missing}: No such file`, 1);
    return output(args.map((file) => files[file].replace(/\n$/, "")).join("\n"));
  }
  return output("That command isn't recorded. Type help to see what you can try.", 127);
}
