"use client";
import { useState } from "react";
import { normalizeUser } from "@/lib/storage";

export function Login({ onLogin }: { onLogin: (user: string) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState(false);

  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <form
        className="w-full max-w-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const user = normalizeUser(name);
          if (user) onLogin(user);
          else setError(true);
        }}
      >
        <h1 className="text-2xl font-semibold tracking-tight">tuval</h1>
        <p className="mt-1.5 text-sm text-muted">Boş bir sayfa. Ne istediğini yazdıkça sana göre şekillenir.</p>
        <label htmlFor="username" className="mt-7 block text-sm font-medium">
          Kullanıcı adı
        </label>
        <input
          id="username"
          autoFocus
          autoComplete="username"
          maxLength={40}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(false);
          }}
          aria-invalid={error}
          aria-describedby="username-help"
          className="mt-2 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 outline-none focus:border-accent"
        />
        <p id="username-help" className={`mt-2 text-xs ${error ? "text-danger" : "text-muted"}`}>
          {error ? "En az 2 karakter yaz." : "Her kullanıcı adının tuvali ayrıdır ve bu tarayıcıda saklanır. Parola istenmez."}
        </p>
        <button type="submit" className="mt-5 w-full rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:opacity-85">
          Tuvalimi aç
        </button>
      </form>
    </main>
  );
}
