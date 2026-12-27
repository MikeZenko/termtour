# termtour

Let people try your CLI in your docs. Record a few commands on your machine, then give the JSON to a React component. Visitors can press Enter to follow the tour or type a command themselves.

![A visitor runs git diff, checks git status, reads a file and returns to the tour](https://raw.githubusercontent.com/MikeZenko/termtour/main/docs/demo.gif)

The browser plays back saved output. It never starts a shell or sends commands to a server. If someone types an unfamiliar command, `help` lists the ones you recorded.

## Quick start

Install from GitHub in a React 18+ project. You'll need Node.js 22 or newer and Git to follow along.

```sh
npm install git+https://github.com/MikeZenko/termtour.git
npx termtour record "git --version" "node --version" > demo.json
```

Put `demo.json` next to your component.

```tsx
import { Terminal } from "termtour";
import "termtour/style.css";
import demo from "./demo.json";

export function QuickStart() {
  return <Terminal title="Check your tools" demo={demo} />;
}
```

The recorder runs each quoted command locally, in order, in the current directory. It saves the command, combined stdout and stderr, and exit code. **Review the JSON before sharing it.** Anything you put there is public, including hidden files and output from failed commands.

## Try the examples

```sh
git clone https://github.com/MikeZenko/termtour.git
cd termtour
npm install
npm run demo
```

Open [example/index.html](example/index.html) in your browser. Try the Git tour, switch to [GitGuard](https://github.com/MikeZenko/GitGuard), or answer a yes/no prompt. The examples work offline once built.

## Write a demo by hand

A command can return a string or play a sequence of steps. Pressing Enter on an empty input runs the next suggestion. Up and Down browse command history. `clear` clears the screen and Reset restarts the tour.

```tsx
import { Terminal, type Demo } from "termtour";
import "termtour/style.css";

const demo: Demo = {
  files: { "theme.txt": "night" },
  commands: {
    "palette --version": "palette 1.0",
    "palette init": {
      steps: [
        { prompt: "Use the night palette?", no: "Kept the current theme." },
        { spinner: "Mixing colors…", ms: 600 },
        { output: "\u001b[32m✓\u001b[0m Selected night." },
      ],
    },
  },
  tour: ["palette --version", "cat theme.txt", "palette init"],
};

export function ThemeDemo() {
  return <Terminal title="Palette" demo={demo} autoStart />;
}
```

- `tour` defaults to the command keys in order. Use `[]` to disable suggestions. `autoStart` plays the first step on mount. When switching demos, give `Terminal` a new React `key`.
- `files` enables `ls`, `ls -a` and `cat` over the supplied strings. Commands don't modify those files. `help` and `clear` are reserved.
- `valueFlags: ["--out"]` lets `--out file` match `--out=file`. Exact commands win. Otherwise the player ignores flag order and preserves positional arguments. Record distinct spellings explicitly when flag order matters.
- A `prompt` continues on yes. No or empty input stops the command and prints the optional `no` message.
- Set `--tt-accent`, `--tt-bg`, `--tt-muted`, `--tt-line` or `--tt-height` on your terminal's CSS class to customize it.
- For a custom UI, import `runCommand(line, demo)` and `parseAnsi(text)` from `termtour/core`.

## Recording limits

Use commands that finish on their own. The recorder passes arguments directly to the executable, closes stdin and waits up to 30 seconds per command. It understands simple quoted arguments. Shell pipelines, variable expansion and interactive input aren't supported. Add prompts and spinners by hand.

The player renders ANSI colors and text styles. Full-screen apps that redraw the screen using cursor movement won't replay faithfully.

## Development

Run `bun install --frozen-lockfile`, then `bun run test` and `bun run check`. The tests exercise the recorder, command matching, virtual files, ANSI styling and server rendering.

[MIT license](LICENSE)
