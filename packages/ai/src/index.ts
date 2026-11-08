/**
 * @teambaze/ai — TeamBaze AI (OpenAI API).
 *
 * - Club data only via controlled, permission-aware tools.
 * - No unrestricted database access.
 * - Financial changes, publishing, messaging, and permission changes
 *   require preview + explicit confirmation.
 * - Never claim completion unless the system confirms success.
 */

export interface AiTool {
  name: string;
  description: string;
}

/** Phase 8: implement tools (membership summaries, availability, fixtures, ...). */
export const PLANNED_TOOLS: AiTool[] = [
  { name: "club_info", description: "Answer club information queries." },
  { name: "membership_summary", description: "Summarize membership data." },
  { name: "squad_availability", description: "Summarize squad availability." },
  { name: "fixture_summary", description: "Summarize fixtures." },
  { name: "payments_summary", description: "Summarize outstanding payments." },
  { name: "draft_announcement", description: "Draft announcements (preview only)." },
  { name: "website_content", description: "Generate website content (preview only)." },
];
