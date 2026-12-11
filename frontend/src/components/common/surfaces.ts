/*
 * Surface classes for the minimal pass (docs/design/frontend-prototype.md §11).
 * Content sits on the page background; only the card a screen is about gets a
 * surface and a shadow. Lists use hairlines or a tinted selected row.
 */

/** The one card a screen is about. */
export const FOCAL_CARD = "rounded-[18px] bg-surface px-6 py-[22px] shadow-focal max-sm:px-4";

/** A borderless list row; pair with SELECTED_ROW when it is the selected one. */
export const LIST_ROW = "rounded-xl p-3 text-left transition-colors hover:bg-surface/60";
export const SELECTED_ROW = "bg-surface shadow-row hover:bg-surface";

/** A list whose items are separated by hairlines, with no card around them. */
export const DIVIDER_LIST = "flex flex-col [&>li]:border-t [&>li]:border-line [&>li]:py-3.5";

/** Small group label above a list or section. */
export const GROUP_LABEL = "text-[13px] font-semibold text-muted-foreground";
