import { api } from "@/lib/api";
import * as admin from "@/lib/api/admin";

/* Administration: people, departments, teams, categories, audit log and configuration (roadmap step 10). */

export const listPeople = (query: admin.PeopleQuery) => admin.listPeople(api, query);
export const listDepartments = () => admin.listDepartments(api);
export const listTeams = () => admin.listTeams(api);
export const createTeam = (name: string) => admin.createTeam(api, name);
export const updateTeam = (id: string, change: admin.TeamChange) => admin.updateTeam(api, id, change);
export const listCategories = () => admin.listCategories(api);
export const createCategory = (name: string, defaultTeamId: string | null) =>
  admin.createCategory(api, name, defaultTeamId);
export const updateCategory = (id: string, change: admin.CategoryChange) => admin.updateCategory(api, id, change);
export const listAudit = (query: { area: admin.AuditArea | ""; before: string | null }) => admin.listAudit(api, query);
export const getSystem = () => admin.getSystem(api);
