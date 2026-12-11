import type { Organization, Person } from "@/types";

/*
 * Sample data for the prototype. Chuma Retail & Distribution Group (CRDG) is the
 * fictional reference customer from PROJECT_OVERVIEW.md §6: a Malawian retail,
 * wholesale and distribution group with 11 outlets, 3 warehouses and a head
 * office (15 facilities). Every name, place and figure here is invented.
 */

export const ORGANIZATION: Organization = {
  name: "Chuma Retail & Distribution Group",
  shortName: "CRDG",
};

/** The signed-in person on employee screens until identity is built. */
export const EMPLOYEE: Person = {
  name: "Chikondi Banda",
  role: "Store manager · Old Town (04)",
};

/** The signed-in person on IT screens until identity is built. */
export const TECHNICIAN: Person = {
  name: "Kondwani Phiri",
  role: "Store Systems · L2 technician",
};

/** Where the employee works. Prefills the new-ticket form. */
export const EMPLOYEE_SITE = "Store 04 · Old Town, Lilongwe";
