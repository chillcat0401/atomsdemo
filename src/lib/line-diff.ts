export type LineDiffRow = {
  type: "equal" | "add" | "remove";
  oldLine: number | null;
  newLine: number | null;
  text: string;
};

export type LineDiff = {
  lines: LineDiffRow[];
  additions: number;
  deletions: number;
};

const MAX_MATRIX_CELLS = 160_000;

export function computeLineDiff(before: string, after: string): LineDiff {
  const oldLines = before === "" ? [] : before.split(/\r\n|\r|\n/);
  const newLines = after === "" ? [] : after.split(/\r\n|\r|\n/);
  const lines: LineDiffRow[] = [];
  let additions = 0;
  let deletions = 0;
  let i = 0;
  let j = 0;

  function push(type: LineDiffRow["type"]) {
    const text = type === "add" ? newLines[j] : oldLines[i];
    lines.push({
      type,
      oldLine: type === "add" ? null : ++i,
      newLine: type === "remove" ? null : ++j,
      text,
    });
    if (type === "add") additions++;
    if (type === "remove") deletions++;
  }

  while (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) push("equal");

  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > i && newEnd > j && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  const oldStart = i;
  const newStart = j;
  const rows = oldEnd - oldStart;
  const cols = newEnd - newStart;
  const width = cols + 1;

  if (rows && cols && (rows + 1) * width <= MAX_MATRIX_CELLS) {
    // A bounded longest-common-subsequence matrix keeps nearby edits aligned.
    const lcs = new Uint32Array((rows + 1) * width);
    for (let row = rows - 1; row >= 0; row--) {
      for (let col = cols - 1; col >= 0; col--) {
        const cell = row * width + col;
        lcs[cell] = oldLines[oldStart + row] === newLines[newStart + col]
          ? lcs[cell + width + 1] + 1
          : Math.max(lcs[cell + width], lcs[cell + 1]);
      }
    }

    while (i < oldEnd && j < newEnd) {
      const cell = (i - oldStart) * width + j - newStart;
      if (oldLines[i] === newLines[j]) push("equal");
      else if (lcs[cell + width] >= lcs[cell + 1]) push("remove");
      else push("add");
    }
  }

  // Oversized middles skip the matrix and are emitted as one replacement block.
  while (i < oldEnd) push("remove");
  while (j < newEnd) push("add");
  while (i < oldLines.length) push("equal");

  return { lines, additions, deletions };
}
