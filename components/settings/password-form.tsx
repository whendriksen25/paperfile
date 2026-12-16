"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { isRecoverySession } from "@/lib/supabase/recovery";

/**
 * Sets a new password for the signed-in user. Asks for the current password,
 * unless this session came from a reset link (the user doesn't know it then).
 */
export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [recovery, setRecovery] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const client = createClient();
    (async () => {
      const { data } = await client.auth.getUser();
      setEmail(data.user?.email ?? "");
      setRecovery(await isRecoverySession(client));
    })();
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password !== repeat) {
      setError("The two new passwords are not the same.");
      return;
    }
    setSaving(true);
    try {
      if (!recovery) {
        const { error: checkError } = await supabase.auth.signInWithPassword({
          email,
          password: current,
        });
        if (checkError) {
          setError(
            checkError.status === 400
              ? "Your current password is not correct."
              : checkError.message
          );
          return;
        }
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      // Swap the reset-link session for a normal one, so the next change asks
      // for the current password again. The password is already saved here.
      if (recovery) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (!signInError) setRecovery(false);
      }

      setCurrent("");
      setPassword("");
      setRepeat("");
      setInfo("Password changed.");
      onDone?.();
    } finally {
      setSaving(false);
    }
  }

  if (recovery === null) return <Spinner />;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {/* Tells password managers which login this password belongs to. */}
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      {!recovery && (
        <div className="space-y-1.5">
          <label htmlFor="current-password" className="section-label">
            Current password
          </label>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
        </div>
      )}
      <div className="space-y-1.5">
        <label htmlFor="new-password" className="section-label">
          New password (min 8 characters)
        </label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="repeat-password" className="section-label">
          Repeat new password
        </label>
        <Input
          id="repeat-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          required
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {info && <p className="text-sm text-brand-green">{info}</p>}
      <Button type="submit" disabled={saving} className="w-full">
        {saving ? <Spinner /> : "Save new password"}
      </Button>
    </form>
  );
}
