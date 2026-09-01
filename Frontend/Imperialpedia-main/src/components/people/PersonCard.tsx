import Image from "next/image";
import Link from "next/link";

import { primaryPosition } from "@/lib/data/people";
import type { PersonEntity } from "@/types/person";

/** Directory/sub-hub card: photo, name, current office, country. */
export function PersonCard({ person }: { person: PersonEntity }) {
  const office = primaryPosition(person);
  return (
    <li>
      <Link href={`/people/${person.slug}`} className="group flex items-start gap-4">
        {person.photo ? (
          <div className="relative h-20 w-20 shrink-0 overflow-hidden bg-muted">
            <Image
              src={person.photo.src}
              alt={person.photo.alt}
              fill
              sizes="80px"
              className="object-cover object-top"
            />
          </div>
        ) : (
          <div className="h-20 w-20 shrink-0 bg-muted" />
        )}
        <div className="min-w-0">
          <h3 className="text-base font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
            {person.name}
          </h3>
          {office && (
            <p className="mt-1 text-sm leading-snug text-muted-foreground">{office.office}</p>
          )}
          {person.country && (
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {person.country}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}
