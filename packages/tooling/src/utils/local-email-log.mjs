const LEGACY_HEADER_LINE_COUNT = 5;
const INLINE_START = /^=== .+ email - logged, not sent \(localhost\) ===$/;
const INLINE_END = "=== end of email ===";

/** @param {{ log: string; email: string }} input */
export function selectLocalEmailMessages({ log, email }) {
  const lines = log.split(/\r?\n/);
  const messages = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (INLINE_START.test(line)) {
      const inline = selectInlineMessage({ lines, index, email });
      if (inline === null) {
        break;
      }
      if (inline.value !== null) {
        messages.push({ kind: "inline", value: inline.value });
      }
      index = inline.end;
      continue;
    }

    if (line !== `To: ${email}`) {
      continue;
    }
    const textFile = selectLegacyTextFile({ lines, index });
    if (textFile !== null) {
      messages.push({ kind: "file", value: textFile });
    }
  }

  return messages.reverse();
}

/** @param {{ lines: string[]; index: number; email: string }} input */
function selectInlineMessage({ lines, index, email }) {
  let end = index + 1;
  while (end < lines.length && lines[end].trim() !== INLINE_END) {
    end += 1;
  }
  if (end === lines.length) {
    return null;
  }
  return { end, value: lines[index + 1]?.trim() === `To: ${email}` ? lines.slice(index + 3, end).join("\n") : null };
}

/** @param {{ lines: string[]; index: number }} input */
function selectLegacyTextFile({ lines, index }) {
  for (let offset = 1; offset <= LEGACY_HEADER_LINE_COUNT; offset += 1) {
    const header = lines[index + offset]?.trim();
    if (header === undefined || header.startsWith("To: ") || INLINE_START.test(header)) {
      return null;
    }
    if (header.startsWith("Text: ")) {
      return header.slice("Text: ".length).trim();
    }
  }
  return null;
}
