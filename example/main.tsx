import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Terminal, type Demo } from "../src/index.js";
import git from "./git.json";
import gitguard from "./gitguard.json";

const examples: Record<string, Demo> = {
  Git: {
    ...git,
    tour: ["git diff", "git status --short", "git log --oneline"],
    files: {
      "theme.ts": 'export const theme = {\n  accent: "lime",\n  prompt: "❯",\n};',
      "settings.yml": "theme: night",
      "README.md": "# Signal",
    },
  },
  GitGuard: gitguard,
  Prompt: {
    commands: {
      "palette init": {
        steps: [
          { output: "Found a theme in settings.yml" },
          { prompt: "Use the night palette?", no: "Kept the current palette." },
          { spinner: "Mixing colors…", ms: 700 },
          {
            output:
              "\u001b[32m✓\u001b[0m Selected night.\n\u001b[48;2;180;240;122m   \u001b[48;2;83;177;255m   \u001b[48;2;173;155;254m   \u001b[48;2;248;141;141m   \u001b[0m",
          },
        ],
      },
    },
  },
};

function Playground() {
  const [name, setName] = useState("Git");
  return (
    <>
      <div className="picker" role="group" aria-label="Choose a demo">
        {Object.keys(examples).map((item) => (
          <button key={item} aria-pressed={name === item} onClick={() => setName(item)}>
            {item}
          </button>
        ))}
      </div>
      <Terminal
        autoStart={name === "Git"}
        key={name}
        demo={examples[name]}
        title={name + " demo"}
      />
      <p className="hint">
        Press <kbd>Enter</kbd> to follow the tour or type <code>help</code> to explore.
      </p>
    </>
  );
}

createRoot(document.getElementById("demo")!).render(<Playground />);
