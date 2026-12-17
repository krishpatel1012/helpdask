// A character code from an HTML entity, or the entity unchanged when it is not a valid one.
function fromCodePoint(entity: string, code: number) {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
    ? String.fromCodePoint(code)
    : entity;
}

// Turns HTML into plain text: drops <style>/<script>, keeps line breaks, removes tags and
// decodes the common named entities and numeric ones (&#8217; &#x2019;). &amp; goes last, so
// "&amp;lt;" stays "&lt;".
export function htmlToText(html: string) {
  return html
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x([0-9a-f]+);/gi, (entity, hex: string) => fromCodePoint(entity, parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (entity, decimal: string) => fromCodePoint(entity, Number(decimal)))
    .replace(/&amp;/g, "&")
    .replace(/[ \t\u00a0]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The ticket body of an email: its text part, or else its HTML part as text.
export function emailBody({ text, html }: { text?: string; html?: string }) {
  return text?.trim() ? text.trim() : htmlToText(html ?? "");
}
