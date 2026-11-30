import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";

/** A plain GET form: works without JavaScript and keeps the search in the address bar. */
export function SearchBox({
  placeholder,
  defaultValue,
  hidden,
  label = "Search",
}: {
  placeholder: string;
  defaultValue: string;
  /** Extra values to carry along, e.g. the Active/Archived tab. */
  hidden?: Record<string, string | undefined>;
  label?: string;
}) {
  return (
    <form role="search" className="flex w-full max-w-md gap-2" action="">
      {Object.entries(hidden ?? {}).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
      <label htmlFor="q" className="sr-only">
        {label}
      </label>
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={80}
        className={inputClass}
      />
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </form>
  );
}
