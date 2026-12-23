import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { lastPool } from "../pools/last-pool.ts";

/**
 * Sends a visitor on to the standings they viewed last. It happens in the browser, as the HTML is
 * cached and the same for everyone.
 */
export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: "/pool/$pool", params: { pool: lastPool() }, replace: true });
  }, [navigate]);

  return (
    <main>
      <p>
        <a href="/pool/a">Standings</a>
      </p>
    </main>
  );
}
