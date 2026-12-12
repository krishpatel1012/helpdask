import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router";
import { z } from "zod";
import { authClient } from "../lib/auth-client";

const loginSchema = z.object({
  email: z
    .string()
    .min(1, { error: "Email is required." })
    .pipe(z.email({ error: "Enter a valid email address." })),
  password: z.string().min(1, { error: "Password is required." }),
});

type LoginValues = z.infer<typeof loginSchema>;

const inputClass =
  "mt-1 w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-1";
const okInput = "border-gray-300 focus:border-gray-900 focus:ring-gray-900";
const badInput = "border-red-500 bg-red-50 focus:border-red-500 focus:ring-red-500";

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
    // Validate when a field loses focus, then live as the user types.
    mode: "onTouched",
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
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold">Ticket Man</h1>
        <p className="mt-1 text-sm text-gray-500">Sign in to your account</p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...register("email")}
              className={`${inputClass} ${errors.email ? badInput : okInput}`}
            />
            {errors.email && (
              <p id="email-error" className="mt-1 text-sm text-red-600">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...register("password")}
              className={`${inputClass} ${errors.password ? badInput : okInput}`}
            />
            {errors.password && (
              <p id="password-error" className="mt-1 text-sm text-red-600">
                {errors.password.message}
              </p>
            )}
          </div>

          {errors.root?.server && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {errors.root.server.message}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-md bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
