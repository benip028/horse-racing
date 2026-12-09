"use client";

import { useCallback, useEffect, useState } from "react";
import { parseMemberPlan, type MemberPlan } from "@/lib/auth/membership";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export function useMemberPlan() {
  const [plan, setPlan] = useState<MemberPlan | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setPlan(null);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/account/me", { cache: "no-store" });
      const data = await res.json();
      if (data.user && data.profile) {
        setPlan(parseMemberPlan(data.profile.plan));
      } else {
        setPlan(null);
      }
    } catch {
      setPlan(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const isAdmin = plan === "admin";

  return { plan, isAdmin, loading, refresh };
}