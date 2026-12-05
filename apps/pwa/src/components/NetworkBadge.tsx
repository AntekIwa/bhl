import { useOnline } from "../lib/hooks";

export function NetworkBadge() {
  const online = useOnline();
  return (
    <span className={`net-badge ${online ? "net-online" : "net-offline"}`} aria-live="polite">
      <span className="net-dot" aria-hidden="true" />
      {online ? "Online" : "Offline"}
    </span>
  );
}
