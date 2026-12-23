/** For an address with no page behind it. */
export function NotFoundPage() {
  return (
    <main>
      <h1>Page not found</h1>
      <p>
        {/* Home goes on to the standings viewed last. */}
        <a href="/">Go to the standings</a>
      </p>
    </main>
  );
}

/** For a page whose data couldn't be read. It doesn't show the error, which is no use to a viewer. */
export function ErrorPage() {
  return (
    <main>
      <h1>This page didn't load</h1>
      <p>
        {/* The address already open. A plain link works even if no script has. */}
        <a href="">Try again</a>
      </p>
    </main>
  );
}
