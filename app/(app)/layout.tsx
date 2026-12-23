import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NavProgress } from "@/components/layout/nav-progress";
import { AppShell } from "@/components/layout/app-shell";
import { AssistantChat } from "@/components/assistant/assistant-chat";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell>
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {children}
      <AssistantChat />
    </AppShell>
  );
}
