import { useStore } from "@/lib/store";
import { useLiveConnection, type GuestScope } from "./use-live-connection";

export function useLiveUpdates(
  refresh: () => void | Promise<void>,
  enabled = true,
  guest?: GuestScope,
) {
  const { user } = useStore();
  useLiveConnection(refresh, enabled, user, guest);
}
