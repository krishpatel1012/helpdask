import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "../lib/auth-client";
import { APP_NAME, Logo } from "../components/Logo";

const loginSchema = z.object({
  email: z
    .string()
    .min(1, { error: "Email is required." })
    .pipe(z.email({ error: "Enter a valid email address." })),
  password: z.string().min(1, { error: "Password is required." }),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { data: session, isPending } = authClient.useSession();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    // Not onTouched: leaving an empty field should not show an error.
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: { email: "", password: "" },
  });

  // Already logged in: go straight to the home page.
  if (!isPending && session) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit({ email, password }: LoginValues) {
    try {
      const { error } = await authClient.signIn.email({ email, password });
      if (error) {
        setError("root.server", {
          message:
            error.status === 401
              ? "Invalid email or password."
              : (error.message ?? "Could not sign in. Please try again."),
        });
        return;
      }
      navigate("/", { replace: true });
    } catch {
      setError("root.server", { message: "Cannot reach the server. Please try again." });
    }
  }

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <BrandPanel />

      <div className="flex items-center justify-center bg-card px-6 py-16">
        <div className="w-full max-w-sm">
          {/* On wide screens the name is on the brand panel. */}
          <p className="mb-10 flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-primary lg:hidden">
            <Logo className="size-9 shrink-0" />
            {APP_NAME}
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">Sign in</h1>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8">
            <FieldGroup>
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  {...register("email")}
                />
                <FieldError id="email-error" errors={[errors.email]} />
              </Field>

              <Field data-invalid={!!errors.password}>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  {...register("password")}
                />
                <FieldError id="password-error" errors={[errors.password]} />
              </Field>

              {errors.root?.server && (
                <Alert variant="destructive">
                  <AlertDescription>{errors.root.server.message}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
                {isSubmitting ? "Signing in..." : "Sign in"}
              </Button>
            </FieldGroup>
          </form>
        </div>
      </div>
    </main>
  );
}

// A preview of the app on the brand panel: sample student emails in the queue (status strip and
// dot like the tickets list). Made-up examples.
const PREVIEW_TICKETS = [
  { subject: "Can't open lesson 4", from: "Priya Shah", time: "2m", status: "Open", color: "bg-status-open" },
  { subject: "Certificate not received", from: "Arjun Mehta", time: "1h", status: "Resolved", color: "bg-status-resolved" },
  { subject: "Refund for the May cohort", from: "Mei Lin", time: "3h", status: "Open", color: "bg-status-open" },
  { subject: "Change my email address", from: "Kabir Singh", time: "1d", status: "Closed", color: "bg-status-closed" },
];

// Left half on wide screens: the name, then the preview. Decoration only, so hidden from
// screen readers. The rows come in once on load (not with reduced motion).
function BrandPanel() {
  return (
    <div
      aria-hidden
      className="hidden flex-col justify-between overflow-hidden bg-brand p-10 text-brand-foreground lg:flex"
    >
      <p className="flex h-11 items-center gap-3 text-xl font-extrabold tracking-tight">
        <Logo className="size-11 shrink-0" />
        {APP_NAME}
      </p>

      <div className="mx-auto w-full max-w-lg">
        <div className="overflow-hidden rounded-lg bg-white/[0.06] ring-1 ring-white/15">
          {PREVIEW_TICKETS.map((ticket, index) => (
            <div
              key={ticket.subject}
              className="relative flex items-center gap-4 border-b border-white/10 py-3.5 pr-5 pl-6 last:border-b-0 motion-safe:animate-in motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-left-3 motion-safe:duration-500"
              style={{ animationDelay: `${index * 90}ms` }}
            >
              <span className={`absolute inset-y-0 left-0 w-1 ${ticket.color}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{ticket.subject}</p>
                <p className="mt-0.5 text-xs text-brand-foreground/60">{ticket.from}</p>
              </div>
              <span className="flex items-center gap-1.5 text-xs text-brand-foreground/80">
                <span className={`size-1.5 rounded-full ${ticket.color}`} />
                {ticket.status}
              </span>
              <span className="w-6 text-right text-xs text-brand-foreground/50 tabular-nums">
                {ticket.time}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Same height as the name above, so the preview stays centred. */}
      <div className="h-11" />
    </div>
  );
}
