import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseAnsi, runCommand, Terminal } from "../dist/index.js";

test("record a quoted argument and replay it with the same exit code and both streams", () => {
  const command = `node -e "console.log('out'); console.error('err'); process.exitCode = 3"`;
  const run = spawnSync(process.execPath, ["dist/record.js", "record", command], {
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  const demo = JSON.parse(run.stdout);
  assert.deepEqual(demo.tour, [command]);
  assert.deepEqual(runCommand(command, demo), {
    command,
    steps: [{ output: "out\nerr" }],
    exitCode: 3,
  });
});

test("normalize flag order, values and quoting without moving positional arguments", () => {
  const command = 'paint "hello there" --out art.txt --color';
  const demo = { valueFlags: ["--out"], commands: { [command]: "saved" } };
  assert.equal(runCommand("paint --color 'hello there' --out=art.txt", demo).command, command);
  assert.equal(runCommand("paint --color 'hello there' --out=other.txt", demo).exitCode, 127);
  assert.equal(runCommand("paint 'hello", demo).exitCode, 2);
  const literal = { commands: { "tool -- -a -b": "ok" } };
  assert.equal(runCommand("tool -- -b -a", literal).exitCode, 127);
});

test("virtual files only come from the demo", () => {
  const demo = { files: { "a/b": "text", ".hidden": "also public" }, commands: {} };
  assert.equal(runCommand("ls", demo).steps[0].output, "a/");
  assert.equal(runCommand("ls -a", demo).steps[0].output, ".hidden  a/");
  assert.equal(runCommand("cat a/b", demo).steps[0].output, "text");
  assert.equal(runCommand("cat constructor", demo).exitCode, 1);
  assert.equal(runCommand("toString", demo).exitCode, 127);
});

test("color changes, resets and invisible terminal controls", () => {
  const text = "\x1b]0;title\x07\x1b[1;38;5;196mred\x1b[22;38;2;10;20;30mRGB\x1b[mplain";
  assert.deepEqual(parseAnsi(text), [
    { text: "red", style: { color: "#ff0000", fontWeight: 700 } },
    { text: "RGB", style: { color: "#0a141e" } },
    { text: "plain", style: {} },
  ]);
});

test("render recorded text on the server and pause at the first question", () => {
  const demo = {
    commands: {
      start: {
        steps: [
          { output: "<button>literal</button>" },
          { prompt: "Continue?" },
          { output: "after the question" },
        ],
      },
    },
  };
  const html = renderToStaticMarkup(createElement(Terminal, { demo, autoStart: true }));
  assert.match(html, /&lt;button&gt;literal/);
  assert.match(html, /Continue\?/);
  assert.doesNotMatch(html, /after the question/);
});
