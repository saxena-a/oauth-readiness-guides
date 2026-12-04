import type { Claim, Gotcha, Requirement } from "@/lib/schema";
import { ClaimRefs } from "./claim-refs";
import { EmptyNote, Section } from "./section";

type Claims = ReadonlyMap<string, Claim>;

export function Requirements({
  requirements,
  claims,
}: {
  requirements: readonly Requirement[];
  claims: Claims;
}) {
  const groups = [
    { key: "dev", title: "For dev" },
    { key: "production", title: "For production" },
  ] as const;
  return (
    <Section id="requirements" title="Requirements">
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((group) => {
          const items = requirements.filter((requirement) => requirement.requiredFor === group.key);
          return (
            <div key={group.key}>
              <h3 className="text-sm font-medium text-zinc-700">{group.title}</h3>
              {items.length === 0 ? (
                <EmptyNote>None listed.</EmptyNote>
              ) : (
                <ul className="mt-2 space-y-2">
                  {items.map((requirement) => (
                    <li key={requirement.id} className="flex gap-2 text-sm text-zinc-800">
                      <input
                        type="checkbox"
                        id={`req-${requirement.id}`}
                        className="mt-1 size-4 accent-zinc-800"
                      />
                      <label htmlFor={`req-${requirement.id}`}>
                        {requirement.item}
                        <ClaimRefs ids={requirement.claimIds} claims={claims} />
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export function Gotchas({ gotchas, claims }: { gotchas: readonly Gotcha[]; claims: Claims }) {
  return (
    <Section id="gotchas" title="Gotchas">
      {gotchas.length === 0 ? (
        <EmptyNote>None found in the sources.</EmptyNote>
      ) : (
        <ul className="space-y-3">
          {gotchas.map((gotcha) => (
            <li key={gotcha.id} className="text-sm">
              <h3 className="font-medium text-zinc-900">{gotcha.title}</h3>
              <p className="text-zinc-700">
                {gotcha.detail}
                <ClaimRefs ids={gotcha.claimIds} claims={claims} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function Uncertainties({ items }: { items: readonly string[] }) {
  return (
    <Section id="uncertainties" title="Uncertainties">
      {items.length === 0 ? (
        <EmptyNote>None recorded.</EmptyNote>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-800">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}
