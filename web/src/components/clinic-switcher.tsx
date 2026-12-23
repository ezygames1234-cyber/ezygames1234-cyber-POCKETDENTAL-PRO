import { switchActivePractice } from "@/app/actions/practice";
import type { ActivePracticeMembership, ActivePracticeOption } from "@/lib/active-practice";

export default function ClinicSwitcher({
  memberships,
  practices,
  activePracticeId,
  returnTo = "/",
}: {
  memberships: ActivePracticeMembership[];
  practices: ActivePracticeOption[];
  activePracticeId: string;
  returnTo?: string;
}) {
  if (memberships.length < 2) return null;
  const accessibleIds = new Set(memberships.map((membership) => membership.practice_id));

  return (
    <form action={switchActivePractice} className="clinic-switcher">
      <label htmlFor="active-clinic-select">Active clinic</label>
      <select id="active-clinic-select" name="practice_id" defaultValue={activePracticeId}>
        {practices.filter((practice) => accessibleIds.has(practice.id)).map((practice) => (
          <option key={practice.id} value={practice.id}>{practice.name}</option>
        ))}
      </select>
      <input type="hidden" name="return_to" value={returnTo} />
      <button type="submit">Switch clinic</button>
    </form>
  );
}
