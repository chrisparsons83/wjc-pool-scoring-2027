import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { DEFAULT_STANDINGS, lastStandings } from "../pools/last-standings.ts";
import { standingsPath } from "../pools/pool.ts";

/**
 * Sends a visitor on to the standings they viewed last. It happens in the browser, as the HTML is
 * cached and the same for everyone.
 */
export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: standingsPath(lastStandings()), replace: true });
  }, [navigate]);

  return (
    <main>
      <p>
        <a href={standingsPath(DEFAULT_STANDINGS)}>Standings</a>
      </p>
    </main>
  );
}
