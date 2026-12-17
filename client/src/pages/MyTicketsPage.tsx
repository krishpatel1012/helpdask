import { TicketsPage } from "./TicketsPage";

// /my-tickets: the Tickets table, limited to the tickets assigned to the logged-in user.
export function MyTicketsPage() {
  return <TicketsPage title="My tickets" assignedToMe />;
}
