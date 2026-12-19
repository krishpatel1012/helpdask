import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteTicket, type Ticket, ticketQuery } from "../lib/tickets";

// "Delete ticket" button on the detail page; asks for confirmation, soft-deletes the ticket and
// goes back to the list (`listPath`). Render it for admins only (the API refuses agents).
export function DeleteTicketDialog({ ticket, listPath }: { ticket: Ticket; listPath: string }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: () => deleteTicket(String(ticket.id)),
    onSuccess: async () => {
      await navigate(listPath, { replace: true });
      // The lists and the dashboard numbers, but not the deleted ticket: it would answer 404.
      const deletedKey = ticketQuery(String(ticket.id)).queryKey;
      queryClient.removeQueries({ queryKey: deletedKey });
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  function onOpenChange(next: boolean) {
    setOpen(next);
    // Clear a previous error so the dialog opens clean next time.
    if (!next) mutation.reset();
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger render={<Button variant="destructive" className="mt-4 w-full" />}>
        <Trash2 aria-hidden />
        Delete ticket
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete ticket?</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            Ticket #{ticket.id} ({ticket.subject}) will be deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not delete the ticket. Please try again.</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
