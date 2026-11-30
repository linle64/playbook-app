/** G2 thresholds from the v3 plan (section 4). Two of four met = continue. */
export type Stats = {
  generated_at: string;
  users_first_entry: number;
  users_5plus: number;
  users_used_again: number;
  users_match_shown: number;
  users_email_linked: number;
  users_pro_click: number;
  pro_emails: number;
  week2_cohort: number;
  week2_returned: number;
  used_again_total: number;
  ai_fallback_user_days: number;
  search_fallback_user_days: number;
  weekly: { week: string; name: string; actors: number }[];
  sources?: { entries_by_source: Record<string, number>; agent_tokens_active: number; agent_users: number } | null;
};

export type Gate = { label: string; value: string; target: string; met: boolean };

export function gates(s: Stats): Gate[] {
  const rate = s.week2_cohort > 0 ? s.week2_returned / s.week2_cohort : 0;
  return [
    { label: "Users with 5+ entries", value: String(s.users_5plus), target: "≥ 50", met: s.users_5plus >= 50 },
    {
      label: "Week-2 return rate",
      value: s.week2_cohort ? `${Math.round(rate * 100)}% (${s.week2_returned}/${s.week2_cohort})` : "no cohort yet",
      target: "≥ 25%",
      met: s.week2_cohort > 0 && rate >= 0.25,
    },
    { label: "Users who tapped \"Used it again\"", value: String(s.users_used_again), target: "≥ 20", met: s.users_used_again >= 20 },
    { label: "Pro waitlist emails", value: String(s.pro_emails), target: "≥ 30", met: s.pro_emails >= 30 },
  ];
}

export function verdict(g: Gate[]): "continue" | "not yet" {
  return g.filter((x) => x.met).length >= 2 ? "continue" : "not yet";
}
