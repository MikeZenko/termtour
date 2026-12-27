#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tokenize, type Recording } from "./core.js";

/** Keep stdout and stderr in emission order. Only the author runs this command. */
function capture(line: string): Recording {
  const [program, ...args] = tokenize(line);
  if (!program || line === "help" || line === "clear") {
    throw new Error(`Choose an executable command instead of "${line}".`);
  }
  const dir = mkdtempSync(join(tmpdir(), "termtour-"));
  try {
    const path = join(dir, "output");
    const fd = openSync(path, "w");
    let result;
    try {
      result = spawnSync(program, args, {
        stdio: ["ignore", fd, fd],
        timeout: 30_000,
        env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? "1" },
      });
    } finally {
      closeSync(fd);
    }
    if (result.error) throw result.error;
    if (result.status === null) throw new Error(`${program} stopped by ${result.signal}`);
    const output = readFileSync(path, "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");
    return { steps: [{ output }], exitCode: result.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const [verb, ...lines] = process.argv.slice(2);
if (verb === "record" && lines.length) {
  try {
    const tour = [...new Set(lines.map((line) => line.trim()))];
    const commands = Object.fromEntries(tour.map((line) => [line, capture(line)]));
    console.log(JSON.stringify({ commands, tour }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
} else {
  console.error('Usage: termtour record "git --version" "git status --short" > demo.json');
  console.error("Runs the listed programs locally. Review the JSON before sharing it.");
  if (verb !== "--help" && verb !== "-h") process.exitCode = 1;
}
