import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";

// Renders `ui` inside a fresh QueryClient, so tests don't share cached data.
// Retries are off so a failing request shows its error state at once.
// `route` wraps `ui` in a MemoryRouter at that URL, for pages that read the URL.
export function renderWithQueryClient(ui: ReactElement, { route }: { route?: string } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const content = route ? <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter> : ui;
  return render(<QueryClientProvider client={queryClient}>{content}</QueryClientProvider>);
}
