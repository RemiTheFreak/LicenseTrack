/**
 * Turn a database error into a message a staff member can act on. Raw
 * database text never reaches the screen: it can name tables and columns.
 */
export type DbError = { code?: string | null; message?: string | null; details?: string | null } | null;

export type Subject = "company" | "branch" | "lto" | "staff" | "setting" | "alert";

export function friendlyDbError(error: DbError, subject: Subject): string {
  const code = error?.code ?? "";
  const text = `${error?.message ?? ""} ${error?.details ?? ""}`.toLowerCase();

  if (subject === "lto") {
    if (code === "23505") return "This branch already has an LTO record. Open it from the LTO list instead of adding another.";
    if (code === "23514") return "The expiry date cannot be before the issue date.";
    if (text.includes("use \"renew\"")) return "To move the expiry date forward, use Renew. That keeps the renewal history.";
    if (text.includes("cancelled lto cannot be renewed")) return "A cancelled LTO cannot be renewed. Change its status back to Active first.";
    if (text.includes("must be later than the current expiry")) return "The new expiry date must be later than the current expiry date.";
    if (text.includes("cannot be before the new issue date")) return "The new expiry date cannot be before the new issue date.";
  }
  if (subject === "staff" && text.includes("at least one active administrator")) {
    return "At least one active administrator is required. Make someone else an administrator first.";
  }
  if (subject === "staff" && (code === "42501" || text.includes("only an administrator"))) {
    return "Only an administrator can change staff accounts.";
  }
  if (code === "23505") {
    return subject === "company"
      ? "A company with this name already exists (capital letters and extra spaces are ignored). Use a different name, or open the existing company."
      : "This company already has a branch with that name. Use a different branch name.";
  }
  if (code === "23514" && text.includes("email")) {
    return "That email address was not accepted. Check it and try again.";
  }
  if (code === "23503") {
    return "That record no longer exists. Go back to the list and refresh.";
  }
  if (code === "42501" || text.includes("only an administrator")) {
    return text.includes("only an administrator")
      ? "Only an administrator can archive or restore records."
      : "You do not have permission to do that. If this looks wrong, ask an administrator.";
  }
  if (code === "PGRST116") {
    return "That record could not be found. It may have been removed. Go back and refresh.";
  }
  return "Something went wrong while saving. Nothing was changed. Please try again.";
}
