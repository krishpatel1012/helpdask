import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { toProfilePhoto } from "../lib/photos";
import { renderWithQueryClient } from "../test/render";
import { PhotoDialog } from "./PhotoDialog";

const refetch = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: null, refetch }) },
}));
// Making the photo needs a real canvas; what it refuses is tested in lib/photos.test.ts.
vi.mock("../lib/photos", async (original) => ({
  ...(await original<typeof import("../lib/photos")>()),
  toProfilePhoto: vi.fn(),
}));

const PHOTO = new Blob(["photo"], { type: "image/jpeg" });
const file = new File(["original"], "me.png", { type: "image/png" });

function openDialog(image: string | null = null) {
  renderWithQueryClient(
    <PhotoDialog user={{ name: "Asha Agent", image }} trigger={<button type="button" />}>
      Profile
    </PhotoDialog>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Profile" }));
  const dialog = within(screen.getByRole("dialog", { name: "Your photo" }));
  return {
    dialog,
    save: () => dialog.getByRole("button", { name: "Save" }),
    choose: () => fireEvent.change(dialog.getByLabelText("Photo file"), { target: { files: [file] } }),
    picture: () => screen.getByRole("dialog").querySelector("img"),
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
  refetch.mockClear();
  vi.mocked(toProfilePhoto).mockReset().mockResolvedValue(PHOTO);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview");
  vi.spyOn(URL, "revokeObjectURL").mockReturnValue();
});

describe("PhotoDialog", () => {
  it("previews the chosen photo and sends nothing until Save", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({ data: {} });
    const { dialog, save, choose, picture } = openDialog();
    expect(save()).toBeDisabled();
    expect(dialog.queryByRole("button", { name: "Remove photo" })).toBeNull();

    choose();
    await waitFor(() => expect(picture()).toHaveAttribute("src", "blob:preview"));
    expect(put).not.toHaveBeenCalled();

    fireEvent.click(save());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(put).toHaveBeenCalledWith("/photos/me", PHOTO, {
      headers: { "Content-Type": "image/jpeg" },
    });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("removes the current photo", async () => {
    const remove = vi.spyOn(api, "delete").mockResolvedValue({});
    const { dialog, picture } = openDialog("/api/photos/1?v=1");
    expect(picture()).toHaveAttribute("src", "/api/photos/1?v=1");

    fireEvent.click(dialog.getByRole("button", { name: "Remove photo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(remove).toHaveBeenCalledWith("/photos/me");
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("says why a file can't be used, and Save stays disabled", async () => {
    vi.mocked(toProfilePhoto).mockRejectedValue(new Error("Choose an image file."));
    const { dialog, save, choose } = openDialog();

    choose();
    expect(await dialog.findByRole("alert")).toHaveTextContent("Choose an image file.");
    expect(save()).toBeDisabled();
  });

  it("keeps the chosen photo when saving fails, so it can be tried again", async () => {
    vi.spyOn(api, "put").mockRejectedValue(new Error("down"));
    const { dialog, save, choose, picture } = openDialog();

    choose();
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Could not save your photo. Please try again.",
    );
    expect(picture()).toHaveAttribute("src", "blob:preview");
    expect(save()).toBeEnabled();
    expect(refetch).not.toHaveBeenCalled();
  });
});
