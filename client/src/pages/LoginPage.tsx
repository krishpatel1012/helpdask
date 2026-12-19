import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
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
  const [passwordShown, setPasswordShown] = useState(false);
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
    setPasswordShown(false);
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

  // One big ticket, like the logo: a marigold stub with the name, a tear line, and the form on
  // the paper part. On phones the stub is a strip on top.
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand px-4 py-10 sm:px-8">
      <div className="flex w-full max-w-md flex-col md:max-w-4xl md:flex-row">
        <div className="ticket-notch flex items-center gap-3 rounded-t-3xl bg-sidebar-marker px-7 py-5 text-brand [--notch-a:0%_100%] [--notch-b:100%_100%] motion-safe:animate-in motion-safe:duration-500 motion-safe:ease-out motion-safe:fade-in motion-safe:slide-in-from-top-6 md:w-80 md:shrink-0 md:flex-col md:items-start md:justify-between md:rounded-l-3xl md:rounded-tr-none md:p-10 md:[--notch-a:100%_0%] md:motion-safe:slide-in-from-top-0 md:motion-safe:slide-in-from-left-10">
          <Logo ink className="size-10 shrink-0 md:-ml-1 md:size-24" />
          <p className="text-xl font-extrabold tracking-tight md:text-4xl md:leading-[1.05]">
            {APP_NAME}
          </p>
        </div>

        <div className="ticket-notch min-w-0 flex-1 rounded-b-3xl border-t-2 border-dashed border-input bg-card px-7 pt-9 pb-10 [--notch-a:0%_0%] [--notch-b:100%_0%] md:rounded-r-3xl md:rounded-bl-none md:border-t-0 md:border-l-2 md:px-14 md:py-16 md:[--notch-b:0%_100%]">
          <h1 className="text-3xl font-extrabold tracking-tight">Sign in</h1>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8">
            <FieldGroup>
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  className="h-11"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  {...register("email")}
                />
                <FieldError id="email-error" errors={[errors.email]} />
              </Field>

              <Field data-invalid={!!errors.password}>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <div className="relative">
                  <Input
                    id="password"
                    type={passwordShown ? "text" : "password"}
                    className="h-11 pr-12"
                    autoComplete="current-password"
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    {...register("password")}
                  />
                  {/* Named by text, not aria-label: the e2e tests' getByLabel("Password") would
                      match the button too. */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-1.5 right-1.5 text-muted-foreground"
                    onClick={() => setPasswordShown((shown) => !shown)}
                  >
                    {passwordShown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    <span className="sr-only">{passwordShown ? "Hide password" : "Show password"}</span>
                  </Button>
                </div>
                <FieldError id="password-error" errors={[errors.password]} />
              </Field>

              {errors.root?.server && (
                <Alert variant="destructive">
                  <AlertDescription>{errors.root.server.message}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" size="lg" disabled={isSubmitting} className="h-11 w-full text-base">
                {isSubmitting ? "Signing in..." : "Sign in"}
              </Button>
            </FieldGroup>
          </form>
        </div>
      </div>
    </main>
  );
}
