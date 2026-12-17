import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { emailTakenMessage, type User, updateUser, updateUserSchema } from "../lib/users";

// Pencil button for a users-table row; opens a form pre-filled with the user's name and
// email. The role is not editable here.
export function EditUserDialog({ user }: { user: User }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${user.name}`} />}
      >
        <Pencil />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>Change {user.name}'s details.</DialogDescription>
        </DialogHeader>
        {/* The dialog unmounts its content when closed, so the form starts from the row's data. */}
        <EditUserForm user={user} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditUserForm({ user, onSaved }: { user: User; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(updateUserSchema),
    // Validate on submit, then live as the user types (not on blur: see CLAUDE.md).
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: {
      name: user.name,
      email: user.email,
      password: "",
    },
  });

  const mutation = useMutation({
    mutationFn: (values: Parameters<typeof updateUser>[1]) => updateUser(user.id, values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      onSaved();
    },
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 409) {
        setError("email", { message: emailTakenMessage(error) });
        return;
      }
      setError("root.server", { message: "Could not save the changes. Please try again." });
    },
  });

  return (
    <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="edit-user-name">Name</FieldLabel>
          <Input
            id="edit-user-name"
            autoComplete="off"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "edit-user-name-error" : undefined}
            {...register("name")}
          />
          <FieldError id="edit-user-name-error" errors={[errors.name]} />
        </Field>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="edit-user-email">Email</FieldLabel>
          <Input
            id="edit-user-email"
            type="email"
            autoComplete="off"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "edit-user-email-error" : undefined}
            {...register("email")}
          />
          <FieldError id="edit-user-email-error" errors={[errors.email]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="edit-user-password">New password</FieldLabel>
          <Input
            id="edit-user-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            aria-describedby={
              errors.password ? "edit-user-password-error" : "edit-user-password-hint"
            }
            {...register("password")}
          />
          <FieldDescription id="edit-user-password-hint">
            Leave empty to keep the current password.
          </FieldDescription>
          <FieldError id="edit-user-password-error" errors={[errors.password]} />
        </Field>

        {errors.root?.server && (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save changes"}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  );
}
