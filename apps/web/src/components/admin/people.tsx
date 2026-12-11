import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface Person {
  id?: string;
  firstName: string;
  lastName: string;
  username?: string;
  image?: string | null;
  isActive?: boolean;
}

export function initialsOf(person: Person): string {
  const letters = `${person.firstName?.[0] ?? ""}${person.lastName?.[0] ?? ""}`.trim();
  return (letters || person.username?.slice(0, 2) || "?").toUpperCase();
}

export const fullName = (person: Person) => `${person.firstName} ${person.lastName}`.trim() || person.username || "";

const SIZES = { sm: "size-[26px] text-[9.5px]", md: "size-[30px] text-[11px]", lg: "size-12 text-[16px]" } as const;

/** Round photo, or quiet initials; on the accent for the person looking. Deactivated people turn grey. */
export function PersonAvatar({
  person,
  size = "md",
  accent = false,
  className,
}: {
  person: Person;
  size?: keyof typeof SIZES;
  accent?: boolean;
  className?: string;
}) {
  const active = person.isActive !== false;
  const tone =
    accent && active
      ? "bg-primary text-primary-foreground"
      : "bg-surface-2 text-ink-2 shadow-[inset_0_0_0_1px_var(--line)]";
  return (
    <Avatar className={cn(SIZES[size], className)}>
      {person.image && <AvatarImage src={person.image} alt="" className={cn("object-cover", !active && "grayscale")} />}
      <AvatarFallback className={cn("font-display font-bold", tone, !active && "text-ink-3")}>
        {initialsOf(person)}
      </AvatarFallback>
    </Avatar>
  );
}

/** A few faces side by side; the rest is in the count next to it. */
export function AvatarStack({ people, max = 4 }: { people: readonly Person[]; max?: number }) {
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {people.slice(0, max).map((person, index) => (
        <PersonAvatar key={person.id ?? index} person={person} size="sm" />
      ))}
    </span>
  );
}
