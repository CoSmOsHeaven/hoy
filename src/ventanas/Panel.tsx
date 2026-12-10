import { useEffect, useState } from "react";
import { repo } from "../data/repo";

export default function Panel() {
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    repo.items.count().then(setTotal, (e) => setError(String(e)));
  }, []);

  return (
    <main className="panel">
      <h1>Hoy</h1>
      <p className="vacio">Nada por aquí todavía.</p>
      <footer className="estado">
        {error ? `Base de datos: ${error}` : total === null ? "…" : `${total} elementos en la base de datos`}
      </footer>
    </main>
  );
}
