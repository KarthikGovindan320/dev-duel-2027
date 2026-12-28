export interface Entry {
  student: string;
  choices: string[];
}

interface Decision {
  student: string;
  slot: string | null;
  firstFree: string | null;
  standby: string | null;
}

export interface Publication {
  open: string[];
  decisions: Decision[];
}

export interface Evening {
  shared: boolean;
  revision: number;
  entries: Entry[];
  result: Publication | null;
}

// Try an unused hour first. A successful recursive call found an alternative
// for the provisional occupant. Nothing changes on an unsuccessful search.
function seat(
  entry: Entry,
  owners: Map<string, Entry>,
  seen: Set<string>,
): boolean {
  const empty = entry.choices.find((id) => !owners.has(id));
  if (empty) {
    owners.set(empty, entry);
    return true;
  }
  for (const [id, earlier] of owners) {
    if (!entry.choices.includes(id) || seen.has(id)) continue;
    seen.add(id);
    if (seat(earlier, owners, seen)) {
      owners.set(id, entry);
      return true;
    }
  }
  return false;
}

/** Match the largest possible set, preserving admission of every earlier group.
 * Compare with assigning the earliest available accepted hour on arrival.
 * Both calculations use the exact same ordered entries and open hours.
 */
export function allocate(entries: Entry[], open: string[]): Publication {
  const owners = new Map<string, Entry>();
  const taken = new Set<string>();
  const eligible = entries.map(({ student, choices }) => ({
    student,
    choices: open.filter((id) => choices.includes(id)),
  }));
  for (const entry of eligible) seat(entry, owners, new Set());
  const decisions = eligible.map((entry) => {
    const firstFree = entry.choices.find((id) => !taken.has(id)) ?? null;
    if (firstFree) taken.add(firstFree);
    const slot = entry.choices.find((id) => owners.get(id) === entry) ?? null;
    const standby = slot ? null : (entry.choices[0] ?? null);
    return { student: entry.student, slot, firstFree, standby };
  });
  return { open, decisions };
}
