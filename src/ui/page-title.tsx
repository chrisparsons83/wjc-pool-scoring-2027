import { UpdatedAgo } from "./local-time.tsx";

/** A page's name and how fresh it is. */
export function PageTitle({ title, updatedAt }: { title: string; updatedAt: Date | null }) {
  return (
    <>
      <h1>{title}</h1>
      {updatedAt && (
        <p className="quiet">
          <UpdatedAgo at={updatedAt} />
        </p>
      )}
    </>
  );
}
