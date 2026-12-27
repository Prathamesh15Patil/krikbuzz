import PrimaryButton from "../PrimaryButton.jsx";
import Icon from "./Icon.jsx";

export function Loading() {
  return (
    <div aria-busy="true" className="space-y-3">
      <p className="sr-only">Loading the match</p>
      {["h-44", "h-14", "h-14", "h-14"].map((height, index) => (
        <div
          key={index}
          className={`${height} animate-pulse rounded-2xl bg-raised`}
        />
      ))}
    </div>
  );
}

export function EmptyState({ icon = "clock", title, children }) {
  return (
    <div className="px-4 py-8 text-center">
      <Icon name={icon} className="mx-auto mb-3 size-9 text-muted" />
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-muted">{children}</p>
    </div>
  );
}

export function ErrorState() {
  return (
    <div className="card text-center" role="alert">
      <EmptyState icon="alert" title="Could not reach the match">
        Still trying. Check your connection.
      </EmptyState>
      <PrimaryButton onClick={() => window.location.reload()}>
        Try again
      </PrimaryButton>
    </div>
  );
}
