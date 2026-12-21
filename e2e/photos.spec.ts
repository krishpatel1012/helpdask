// Profile photos: the real upload (cut and shrunk in the browser, stored in the database), who
// may see and change them, and what the API refuses.
import { createUser, signInByApi } from "./helpers/auth";
import { createTicket } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

// The smallest body the API takes for a JPEG.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 0xff, 0xd9]);
const jpeg = (data: Buffer) => ({ data, headers: { "Content-Type": "image/jpeg" } });

test("an agent adds a photo, a teammate sees it on a reply, and removing it brings the letter back", async ({
  page,
  context,
  request,
  agent,
  adminApi,
}) => {
  const ticket = await createTicket(request);
  await signInByApi(context.request, agent);
  await context.request.post(`/api/tickets/${ticket.id}/replies`, { data: { body: "Hello" } });
  await page.goto("/");

  // A 900 x 600 picture: red, with a blue strip on the left that the middle square leaves out.
  const picture = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "red";
    context.fillRect(0, 0, 900, 600);
    context.fillStyle = "blue";
    context.fillRect(0, 0, 140, 600);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });

  const profile = page.getByRole("button", { name: "Change your photo" });
  await profile.click();
  const dialog = page.getByRole("dialog", { name: "Your photo" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose photo" }).click();
  await (await chooser).setFiles({
    name: "me.png",
    mimeType: "image/png",
    buffer: Buffer.from(picture, "base64"),
  });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(profile.locator("img")).toBeVisible();

  await page.reload();
  const photo = profile.locator("img");
  await expect(photo).toHaveJSProperty("naturalWidth", 320);
  await expect(photo).toHaveJSProperty("naturalHeight", 320);
  // The left edge is red: the blue strip was cut off.
  const edge = await photo.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    return [...context.getImageData(2, 160, 1, 1).data];
  });
  expect(edge[0]).toBeGreaterThan(200);
  expect(edge[2]).toBeLessThan(60);

  // A teammate gets the photo's address with the reply, and may open it.
  const seen = await (await adminApi.get(`/api/tickets/${ticket.id}`)).json();
  const { image } = seen.ticket.replies[0].author;
  expect(image).toBe(await photo.getAttribute("src"));
  const response = await adminApi.get(image);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  expect(response.headers()["cache-control"]).toContain("private");

  await profile.click();
  await dialog.getByRole("button", { name: "Remove photo" }).click();
  await expect(dialog).toBeHidden();
  await expect(photo).toHaveCount(0);
  expect((await adminApi.get(image)).status()).toBe(404);
});

test.describe("API", () => {
  test("a logged-out visitor gets 401", async ({ request, agent }) => {
    expect((await request.get(`/api/photos/${agent.id}`)).status()).toBe(401);
    expect((await request.put("/api/photos/me", jpeg(JPEG))).status()).toBe(401);
    expect((await request.delete("/api/photos/me")).status()).toBe(401);
  });

  test("refuses anything but a small JPEG", async ({ newApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);

    const html = await api.put("/api/photos/me", jpeg(Buffer.from("<script>alert(1)</script>")));
    expect(html.status()).toBe(400);
    expect(await html.json()).toEqual({
      error: "Invalid input",
      fields: { body: "Send a JPEG image." },
    });
    const png = await api.put("/api/photos/me", { data: JPEG, headers: { "Content-Type": "image/png" } });
    expect(png.status()).toBe(400);
    expect((await api.put("/api/photos/me", { data: { image: "x" } })).status()).toBe(400);
    const big = await api.put("/api/photos/me", jpeg(Buffer.concat([JPEG, Buffer.alloc(200 * 1024), JPEG])));
    expect(big.status()).toBe(413);

    expect((await api.get(`/api/photos/${agent.id}`)).status()).toBe(404);
  });

  test("users change only their own photo", async ({ newApi, adminApi, agent }) => {
    const other = await createUser(adminApi);
    const otherApi = await newApi();
    await signInByApi(otherApi, other);
    const saved = await otherApi.put("/api/photos/me", jpeg(JPEG));
    expect(saved.status()).toBe(200);
    const { image, ...rest } = await saved.json();
    expect(rest).toEqual({});

    const api = await newApi();
    await signInByApi(api, agent);
    expect((await api.put(`/api/photos/${other.id}`, jpeg(JPEG))).status()).toBe(404);
    expect((await api.delete(`/api/photos/${other.id}`)).status()).toBe(404);
    // Removing their own (there is none) leaves the other one alone.
    expect((await api.delete("/api/photos/me")).status()).toBe(204);
    expect(await (await api.get(image)).body()).toEqual(JPEG);
  });

  test("a deleted user's photo is deleted", async ({ newApi, adminApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);
    const { image } = await (await api.put("/api/photos/me", jpeg(JPEG))).json();
    const { users } = await (await adminApi.get("/api/users")).json();
    expect(users).toContainEqual(expect.objectContaining({ id: agent.id, image }));

    expect((await adminApi.delete(`/api/users/${agent.id}`)).status()).toBe(204);
    expect((await adminApi.get(image)).status()).toBe(404);
  });
});
