// Moderator and admin tools are built for the staff console, which comes in a later phase.
// Until then they stay off the user app: no links, and their pages answer 404 unless
// NEXT_PUBLIC_STAFF_TOOLS=1 is set (handy for the team while they work on them locally).
export const staffToolsEnabled = process.env.NEXT_PUBLIC_STAFF_TOOLS === "1";
