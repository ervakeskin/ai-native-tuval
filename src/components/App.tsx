"use client";
import { useState } from "react";
import { loadSession, saveSession } from "@/lib/storage";
import { Canvas } from "./Canvas";
import { Login } from "./Login";

/** Oturum yoksa giriş ekranı, varsa yalnızca o kullanıcının tuvali. */
export function App() {
  const [user, setUser] = useState(loadSession);
  const change = (next: string | null) => {
    saveSession(next);
    setUser(next);
  };
  if (!user) return <Login onLogin={change} />;
  // key: kullanıcı değişince önceki tuvalin hiçbir durumu taşınmaz.
  return <Canvas key={user} user={user} onLogout={() => change(null)} />;
}
