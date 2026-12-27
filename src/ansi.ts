export type AnsiStyle = {
  color?: string;
  background?: string;
  fontWeight?: number;
  fontStyle?: "italic";
  textDecoration?: string;
  opacity?: number;
};

export type AnsiSpan = {
  text: string;
  style: AnsiStyle;
};

const BASE_16 = [
  "#1b1d23",
  "#ff6b6b",
  "#7ce38b",
  "#ffd166",
  "#78a6ff",
  "#d88cff",
  "#79d9ff",
  "#e6e6ea",
  "#8f93a2",
  "#ff7b72",
  "#8ef3a1",
  "#ffe083",
  "#9dbbff",
  "#e0a0ff",
  "#8be9fd",
  "#ffffff",
];

const CUBE_STEPS = [0, 95, 135, 175, 215, 255];

/** Map a 256-color terminal palette entry to CSS. */
function xterm256(n: number): string {
  if (n < 16) return BASE_16[n];
  if (n >= 232) {
    const level = 8 + (n - 232) * 10;
    return rgbHex(level, level, level);
  }
  const i = n - 16;
  const r = CUBE_STEPS[Math.floor(i / 36) % 6];
  const g = CUBE_STEPS[Math.floor(i / 6) % 6];
  const b = CUBE_STEPS[i % 6];
  return rgbHex(r, g, b);
}

function rgbHex(r: number, g: number, b: number): string {
  const h = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

type State = {
  fg?: string;
  bg?: string;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  inverse: boolean;
  strike: boolean;
};

function freshState(): State {
  return {
    fg: undefined,
    bg: undefined,
    bold: false,
    dim: false,
    italic: false,
    underline: false,
    inverse: false,
    strike: false,
  };
}

/** Apply one ANSI style change, including indexed and RGB colors. */
function applySgr(state: State, params: number[]): void {
  for (let i = 0; i < params.length; i++) {
    const code = params[i];
    switch (code) {
      case 0:
        Object.assign(state, freshState());
        break;
      case 1:
        state.bold = true;
        break;
      case 2:
        state.dim = true;
        break;
      case 3:
        state.italic = true;
        break;
      case 4:
        state.underline = true;
        break;
      case 7:
        state.inverse = true;
        break;
      case 9:
        state.strike = true;
        break;
      case 22:
        state.bold = false;
        state.dim = false;
        break;
      case 23:
        state.italic = false;
        break;
      case 24:
        state.underline = false;
        break;
      case 27:
        state.inverse = false;
        break;
      case 29:
        state.strike = false;
        break;
      case 39:
        state.fg = undefined;
        break;
      case 49:
        state.bg = undefined;
        break;
      case 38:
      case 48: {
        const isFg = code === 38;
        const mode = params[i + 1];
        if (mode === 5) {
          const idx = Math.min(255, params[i + 2] ?? 0);
          const color = xterm256(idx);
          if (isFg) state.fg = color;
          else state.bg = color;
          i += 2;
        } else if (mode === 2) {
          const r = params[i + 2] ?? 0;
          const g = params[i + 3] ?? 0;
          const b = params[i + 4] ?? 0;
          const color = rgbHex(r, g, b);
          if (isFg) state.fg = color;
          else state.bg = color;
          i += 4;
        }
        break;
      }
      default:
        if (code >= 30 && code <= 37) state.fg = BASE_16[code - 30];
        else if (code >= 90 && code <= 97) state.fg = BASE_16[code - 90 + 8];
        else if (code >= 40 && code <= 47) state.bg = BASE_16[code - 40];
        else if (code >= 100 && code <= 107) state.bg = BASE_16[code - 100 + 8];
        break;
    }
  }
}

function styleFromState(state: State): AnsiStyle {
  const style: AnsiStyle = {};

  let fg = state.fg;
  let bg = state.bg;
  if (state.inverse) {
    fg = state.bg ?? "#0a0a0a";
    bg = state.fg ?? "#f2f2f2";
  }

  if (fg) style.color = fg;
  if (bg) style.background = bg;
  if (state.bold) style.fontWeight = 700;
  if (state.italic) style.fontStyle = "italic";
  if (state.dim) style.opacity = 0.62;

  const deco: string[] = [];
  if (state.underline) deco.push("underline");
  if (state.strike) deco.push("line-through");
  if (deco.length) style.textDecoration = deco.join(" ");

  return style;
}

/** Split terminal output into text and styles, discarding cursor and window controls. */
export function parseAnsi(input: string): AnsiSpan[] {
  const escapes =
    /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[([0-9;]*)m|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[()][AB0]/g;
  const state = freshState();
  const spans: AnsiSpan[] = [];
  let from = 0;
  for (const match of input.matchAll(escapes)) {
    if (match.index > from) {
      spans.push({ text: input.slice(from, match.index), style: styleFromState(state) });
    }
    if (match[1] !== undefined) applySgr(state, match[1].split(";").map(Number));
    from = match.index + match[0].length;
  }
  if (from < input.length) spans.push({ text: input.slice(from), style: styleFromState(state) });
  return spans;
}
