import { createRoot } from "react-dom/client";
import { welcome } from "@civic/design";
import { health } from "@civic/contracts";
health("http://127.0.0.1:8741").then((status) =>
  createRoot(document.getElementById("root")!).render(
    <main>
      CivicResolve · {status}
      <h1>{welcome.en}</h1>
      <input placeholder="Write a complaint" />
    </main>,
  ),
);
