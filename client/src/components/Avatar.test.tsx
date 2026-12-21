import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

const photo = (container: HTMLElement) => container.querySelector("img");

describe("Avatar", () => {
  it("shows the first letter without a photo", () => {
    const { container } = render(<Avatar name="asha Agent" image={null} />);
    expect(container).toHaveTextContent(/^A$/);
    expect(photo(container)).toBeNull();
  });

  it("shows the photo instead of the letter", () => {
    const { container } = render(<Avatar name="Asha" image="/api/photos/1?v=1" />);
    expect(photo(container)).toHaveAttribute("src", "/api/photos/1?v=1");
    expect(container).toHaveTextContent(/^$/);
  });

  it("falls back to the letter when the photo can't be loaded, and tries a new one", () => {
    const { container, rerender } = render(<Avatar name="Asha" image="/api/photos/1?v=1" />);
    fireEvent.error(photo(container)!);
    expect(container).toHaveTextContent(/^A$/);

    rerender(<Avatar name="Asha" image="/api/photos/1?v=2" />);
    expect(photo(container)).toHaveAttribute("src", "/api/photos/1?v=2");
  });
});
