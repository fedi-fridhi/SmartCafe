import type { Role } from "@/data/mock";
export const staffDashboard = (role: Role | null) =>
  role === "admin" || role === "gerant"
    ? "/gerant"
    : role === "barista"
      ? "/barista"
      : role === "serveur"
        ? "/serveur"
        : null;
export const accountHome = (role: Role | null) =>
  staffDashboard(role) ?? (role === "client" ? "/client" : "/connexion");
export function staffRedirect(role: Role | null, path: string) {
  const home = staffDashboard(role);
  return home && path.replace(/\/$/, "") !== home ? home : null;
}
