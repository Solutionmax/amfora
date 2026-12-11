export type UserFilter = "all" | "active" | "admins" | "deactivated";

export const USER_FILTERS: readonly UserFilter[] = ["all", "active", "admins", "deactivated"];

export type UserSection = "admins" | "users" | "deactivated";

export const USER_SECTIONS: readonly UserSection[] = ["admins", "users", "deactivated"];

interface FilterableUser {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  isActive: boolean;
  isAdmin: boolean;
  /** Names of the groups the person is in; the search finds them too. */
  groupNames?: readonly string[];
}

function matchesFilter(user: FilterableUser, filter: UserFilter): boolean {
  switch (filter) {
    case "active":
      return user.isActive;
    case "deactivated":
      return !user.isActive;
    case "admins":
      return user.isAdmin;
    default:
      return true;
  }
}

function matchesQuery(user: FilterableUser, query: string): boolean {
  if (!query) return true;
  const fullName = `${user.firstName} ${user.lastName}`;

  return [fullName, user.username, user.email, ...(user.groupNames ?? [])].some((value) =>
    (value ?? "").toLowerCase().includes(query)
  );
}

/** Users that pass both the text tab and the search box. Never mutates the input. */
export function filterUsers<T extends FilterableUser>(users: readonly T[], filter: UserFilter, search: string): T[] {
  const query = search.trim().toLowerCase();

  return users.filter((user) => matchesFilter(user, filter) && matchesQuery(user, query));
}

/** Where a person sits in the list: deactivated first wins, then administrators, then everyone else. */
export function sectionOf(user: Pick<FilterableUser, "isActive" | "isAdmin">): UserSection {
  if (!user.isActive) return "deactivated";
  return user.isAdmin ? "admins" : "users";
}

/** The list in its three groups, each in the order given. Empty groups are left out. */
export function groupUsers<T extends FilterableUser>(users: readonly T[]): { section: UserSection; users: T[] }[] {
  return USER_SECTIONS.map((section) => ({
    section,
    users: users.filter((user) => sectionOf(user) === section),
  })).filter((group) => group.users.length > 0);
}

/** Counts for the subline and the tabs. */
export function userCounts(users: readonly FilterableUser[]): Record<UserFilter | "total", number> {
  return {
    total: users.length,
    all: users.length,
    active: users.filter((user) => user.isActive).length,
    admins: users.filter((user) => user.isAdmin).length,
    deactivated: users.filter((user) => !user.isActive).length,
  };
}
