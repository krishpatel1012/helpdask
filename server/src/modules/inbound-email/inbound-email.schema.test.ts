import { describe, expect, test } from "bun:test";
import { emailBody, htmlToText } from "./html-to-text";
import { inboundEmailSchema } from "./inbound-email.schema";

const from = { email: "riya@example.com" };

describe("htmlToText", () => {
  test("keeps line breaks and removes tags, styles and scripts", () => {
    expect(
      htmlToText("<style>p{}</style><p>Hello</p><div>World<br>again</div><script>x()</script>"),
    ).toBe("Hello\nWorld\nagain");
  });

  test("decodes named and numeric entities", () => {
    expect(htmlToText("It&#8217;s &#x2019;ok&#39; &lt;3 &amp; more&nbsp;")).toBe(
      "It\u2019s \u2019ok' <3 & more",
    );
  });

  test("decodes &amp; last, so an escaped entity stays as text", () => {
    expect(htmlToText("&amp;lt; &amp;#39;")).toBe("&lt; &#39;");
  });

  test("leaves invalid numeric entities as they are", () => {
    expect(htmlToText("&#0; &#xD800; &#9999999999;")).toBe("&#0; &#xD800; &#9999999999;");
  });
});

describe("emailBody", () => {
  test("prefers the text part", () => {
    expect(emailBody({ text: "  plain  ", html: "<p>html</p>" })).toBe("plain");
  });

  test("uses the HTML when the text is blank", () => {
    expect(emailBody({ text: "  ", html: "<p>html</p>" })).toBe("html");
  });
});

describe("inboundEmailSchema", () => {
  test("accepts an HTML-only email with text in it", () => {
    expect(inboundEmailSchema.safeParse({ from, html: "<p>Help</p>" }).success).toBe(true);
  });

  test.each([
    ["only tags and an image", "<p><img src=x></p>"],
    ["only spaces", "<div>&nbsp;&#160;</div>"],
    ["only a style", "<style>p { color: red }</style>"],
  ])("rejects an HTML body with %s, which would make an empty ticket", (_, html) => {
    const result = inboundEmailSchema.safeParse({ from, text: " ", html });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["body"],
      message: "The email needs a text or HTML body.",
    });
  });

  test("treats category null as no category", () => {
    const result = inboundEmailSchema.safeParse({ from, text: "Hi", category: null });
    expect(result.success).toBe(true);
    expect(result.data?.category ?? null).toBeNull();
  });

  test("accepts a 254-character sender address and rejects a longer one", () => {
    const address = (length: number) => `${"a".repeat(64)}@${"b".repeat(length - 69)}.com`;
    expect(address(254)).toHaveLength(254);
    expect(inboundEmailSchema.safeParse({ from: { email: address(254) }, text: "Hi" }).success).toBe(
      true,
    );
    const result = inboundEmailSchema.safeParse({ from: { email: address(255) }, text: "Hi" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["from", "email"],
      message: "Enter a valid email address.",
    });
  });
});
