import { describe, expect, test } from "bun:test";
import { photoSchema } from "./photos.schema";

describe("photoSchema", () => {
  test("accepts a JPEG", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 0xff, 0xd9]);
    expect(photoSchema.safeParse(jpeg).success).toBe(true);
  });

  test.each([
    ["no body", undefined],
    ["a JSON body", { image: "x" }],
    ["an empty body", Buffer.alloc(0)],
    ["HTML called a JPEG", Buffer.from("<script>alert(1)</script>")],
    ["a PNG", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ["a cut-off JPEG", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])],
  ])("refuses %s", (_, body) => {
    const result = photoSchema.safeParse(body);
    expect(result.error?.issues[0]?.message).toBe("Send a JPEG image.");
  });
});
