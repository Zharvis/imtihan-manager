export function ErrorMessage({ error }: { error: Error | null }) {
  return error ? (
    <p role="alert" className="text-(--ui-destructive)">
      {error.message}
    </p>
  ) : null;
}
