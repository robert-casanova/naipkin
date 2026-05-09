// Stroke font for math characters.
// Coordinates are normalized: x in [0..1], y in [0..1] where y=0 is cap-top, y=1 is baseline.
// Each character is one or more polylines (pen-down sequences).

export type SPt = [number, number, number]; // [x, y, pressure 0-1]
export type CharStroke = SPt[];

// Pressure tapers at stroke start/end, peaks in the middle — like real handwriting.
function s(raw: [number, number][]): SPt[] {
  const n = raw.length;
  return raw.map(([x, y], i) => {
    const t = n < 3 ? 0.5 : i / (n - 1);
    const p = 0.3 + 0.45 * Math.sin(t * Math.PI);
    return [x, y, p];
  });
}

export const CHAR_STROKES: Record<string, CharStroke[]> = {
  "0": [
    s([
      [0.32, 0.02], [0.5, 0], [0.63, 0.1], [0.68, 0.28], [0.68, 0.5],
      [0.68, 0.72], [0.62, 0.9], [0.5, 0.99], [0.32, 1.0], [0.14, 0.9],
      [0.08, 0.72], [0.08, 0.5], [0.08, 0.28], [0.14, 0.1], [0.32, 0.02],
    ]),
  ],
  "1": [
    s([[0.38, 0], [0.29, 0.07], [0.20, 0.10]]),
    [[0.40, 0.01, 0.3], [0.40, 0.15, 0.68], [0.42, 0.50, 0.72], [0.42, 0.85, 0.70], [0.42, 0.99, 0.68], [0.42, 1.06, 0.1]],
    s([[0.25, 0.99], [0.42, 0.99], [0.60, 0.99]]),
  ],
  "2": [
    s([
      [0.01, 0.2], [0.22, 0.07], [0.49, 0.0], [0.64, 0.07], [0.68, 0.25],
      [0.68, 0.39], [0.62, 0.52], [0.48, 0.67], [0.30, 0.82], [0.10, 0.91],
      [0.0, 0.91], [0.08, 0.79], [0.28, 0.68], [0.54, 0.74], [0.82, 0.94], [1.0, 1.0],
    ]),
  ],
  "3": [
    s([
      [0.08, 0.1], [0.22, 0.01], [0.44, 0], [0.61, 0.1], [0.65, 0.26],
      [0.58, 0.42], [0.38, 0.5],
    ]),
    s([
      [0.38, 0.5], [0.6, 0.58], [0.65, 0.74], [0.6, 0.9], [0.44, 1.0],
      [0.22, 0.99], [0.08, 0.9],
    ]),
  ],
  "4": [
    s([[0.29, 0], [0.14, 0.30], [0.0, 0.50], [0.40, 0.50], [1.0, 0.46]]),
    s([[0.77, 0.01], [0.77, 0.22], [0.75, 0.31], [0.73, 0.49], [0.71, 0.65], [0.71, 1.0]]),
  ],
  "5": [
    s([
      [0.65, 0.01], [0.08, 0.01], [0.08, 0.44], [0.28, 0.39], [0.5, 0.39],
      [0.64, 0.51], [0.67, 0.7], [0.6, 0.88], [0.44, 0.99], [0.22, 1.0],
      [0.08, 0.9],
    ]),
  ],
  "6": [
    s([
      [0.6, 0.08], [0.45, 0.01], [0.22, 0.06], [0.08, 0.22], [0.04, 0.45],
      [0.04, 0.68], [0.1, 0.88], [0.28, 0.99], [0.48, 0.98], [0.62, 0.85],
      [0.65, 0.68], [0.6, 0.52], [0.44, 0.44], [0.25, 0.44], [0.06, 0.52],
    ]),
  ],
  "7": [
    s([
      [0.1, 0.26], [0.03, 0.05], [0, 0], [0.35, 0], [0.75, 0.03],
      [1, 0.03], [1, 0.07], [0.9, 0.2], [0.75, 0.38],
      [0.56, 0.62], [0.44, 0.82], [0.36, 1],
    ]),
  ],
  "8": [
    s([
      [0.35, 0.5], [0.14, 0.38], [0.09, 0.22], [0.14, 0.08], [0.3, 0.01],
      [0.5, 0], [0.64, 0.08], [0.69, 0.22], [0.64, 0.38], [0.35, 0.5],
      [0.12, 0.62], [0.07, 0.78], [0.12, 0.92], [0.3, 1.0], [0.5, 1.0],
      [0.65, 0.92], [0.7, 0.78], [0.64, 0.62], [0.35, 0.5],
    ]),
  ],
  "9": [
    s([
      [0.81, 0.02], [0.52, 0], [0.22, 0.08], [0.05, 0.2], [0, 0.3],
      [0.08, 0.39], [0.35, 0.41], [0.65, 0.37], [0.9, 0.25], [1, 0.1],
      [1, 0.04], [0.92, 0.04], [0.91, 0.15], [0.89, 0.3], [0.88, 0.45],
      [0.87, 0.6], [0.85, 0.78], [0.85, 1],
    ]),
  ],
  "+": [
    s([[0.05, 0.5], [0.65, 0.5]]),
    s([[0.35, 0.15], [0.35, 0.85]]),
  ],
  "-": [s([[0.05, 0.5], [0.62, 0.5]])],
  "×": [
    s([[0.05, 0.2], [0.62, 0.8]]),
    s([[0.62, 0.2], [0.05, 0.8]]),
  ],
  "÷": [
    s([[0.05, 0.5], [0.62, 0.5]]),
    s([[0.34, 0.2], [0.36, 0.2], [0.36, 0.26], [0.34, 0.26], [0.34, 0.2]]),
    s([[0.34, 0.74], [0.36, 0.74], [0.36, 0.8], [0.34, 0.8], [0.34, 0.74]]),
  ],
  "=": [
    s([[0.05, 0.38], [0.62, 0.38]]),
    s([[0.05, 0.62], [0.62, 0.62]]),
  ],
  ".": [
    s([[0.18, 0.86], [0.25, 0.84], [0.32, 0.88], [0.28, 0.96], [0.2, 0.97], [0.15, 0.92], [0.18, 0.86]]),
  ],
  ",": [
    s([[0.22, 0.86], [0.28, 0.84], [0.3, 0.9], [0.22, 1.05], [0.16, 1.12]]),
  ],
  "/": [s([[0.58, 0.02], [0.08, 0.98]])],
  " ": [],
  "\n": [],
};

// How far to advance the cursor after each character (in normalized units × charWidth)
export const CHAR_ADVANCE: Record<string, number> = {
  "0": 0.78, "1": 0.58, "2": 0.75, "3": 0.75, "4": 0.78,
  "5": 0.75, "6": 0.75, "7": 0.7,  "8": 0.8,  "9": 0.75,
  "+": 0.72, "-": 0.65, "=": 0.7,  ".": 0.36, ",": 0.38,
  "×": 0.7,  "÷": 0.72, "/": 0.62, " ": 0.4,
};

export function measureAnswerWidth(text: string, fontSize: number): number {
  const charWidth = fontSize * 0.68;
  const letterSpacing = fontSize * 0.06;
  let width = 0;
  for (const char of text) {
    width += (CHAR_ADVANCE[char] ?? 0.7) * charWidth + letterSpacing;
  }
  return width;
}

export interface AiStroke {
  points: number[][];
  size: number;
}

export function generateAnswerStrokes(
  text: string,
  startX: number,
  baselineY: number,
  fontSize: number,
  penSize: number,
): AiStroke[] {
  const result: AiStroke[] = [];
  const charWidth = fontSize * 0.68;
  const letterSpacing = fontSize * 0.06;
  const lineHeight = fontSize * 1.4;
  const strokeSize = penSize;

  const lines = text.split("\n").filter((l) => l.trim().length > 0);

  lines.forEach((line, lineIdx) => {
    const lineBaseY = baselineY + lineIdx * lineHeight;
    let cursorX = startX;

    for (const char of line) {
      const strokes = CHAR_STROKES[char] ?? CHAR_STROKES[" "];
      const advance = (CHAR_ADVANCE[char] ?? 0.7) * charWidth + letterSpacing;

      for (const stroke of strokes) {
        const points = stroke.map(([nx, ny, pressure]) => {
          const x = cursorX + nx * charWidth;
          const y = lineBaseY - fontSize + ny * fontSize;
          return [x, y, pressure];
        });
        result.push({ points, size: strokeSize });
      }

      cursorX += advance;
    }
  });

  return result;
}
