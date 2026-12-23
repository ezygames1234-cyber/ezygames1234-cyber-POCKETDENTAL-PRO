import { cookies } from "next/headers";

export const ACTIVE_PRACTICE_COOKIE = "pocketdental_active_practice";

export type ActivePracticeMembership = {
  practice_id: string;
  role: string;
};

export type ActivePracticeOption = {
  id: string;
  name: string;
};

export async function getActivePractice(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>,
  userId: string
) {
  const { data: memberships, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  if (membershipError) {
    throw new Error("Could not verify your clinic memberships.");
  }
  if (!memberships?.length) return { membership: null, memberships: [], practices: [] };

  const practiceIds = memberships.map((membership) => membership.practice_id);
  const { data: practices, error: practicesError } = await supabase
    .from("practices")
    .select("id, name")
    .in("id", practiceIds)
    .order("name", { ascending: true });

  if (practicesError || !practices?.length) {
    throw new Error("Could not load your clinic list.");
  }

  const cookieStore = await cookies();
  const requestedId = cookieStore.get(ACTIVE_PRACTICE_COOKIE)?.value;
  const selectedMembership = memberships.find((membership) => membership.practice_id === requestedId)
    ?? memberships[0];

  return {
    membership: selectedMembership,
    memberships,
    practices: practices as ActivePracticeOption[],
  };
}
