import "./base.css";
import { createRoot } from "react-dom/client";
import { Login } from "./Login.js";
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <Login
      onSelect={(actor) => {
        sessionStorage.setItem("actor", actor);
      }}
    />,
  );
