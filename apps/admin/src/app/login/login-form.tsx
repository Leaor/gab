"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, type SignInState } from "./actions";

const INITIAL_STATE: SignInState = { error: null, email: "" };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, INITIAL_STATE);
  const [showPassword, setShowPassword] = useState(false);
  const errorId = state.error ? "sign-in-error" : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {/* Always in the page so screen readers announce the message when it appears. */}
      <div role="alert" aria-atomic="true">
        {state.error ? (
          <p
            id="sign-in-error"
            className="rounded-md border border-destructive bg-card px-4 py-3 font-medium text-destructive"
          >
            {state.error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email address</Label>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          defaultValue={state.email}
          aria-describedby={errorId}
          aria-invalid={state.error ? true : undefined}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-end justify-between">
          <Label htmlFor="password">Password</Label>
          <button
            type="button"
            aria-pressed={showPassword}
            aria-controls="password"
            onClick={() => setShowPassword((shown) => !shown)}
            className="-my-2 inline-flex min-h-9 items-center rounded-sm px-1 text-sm font-medium underline decoration-line-strong underline-offset-4 hover:decoration-foreground"
          >
            {showPassword ? "Hide password" : "Show password"}
          </button>
        </div>
        <Input
          id="password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          aria-describedby={errorId}
          aria-invalid={state.error ? true : undefined}
        />
      </div>

      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
