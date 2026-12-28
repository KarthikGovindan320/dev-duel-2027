import "./base.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { createClient } from "./client.js";
import { restore, roomClient } from "./live/rooms.js";

const root = document.getElementById("root");
if (root) {
  const connect = roomClient(fetch);
  const initial = await restore(connect);
  createRoot(root).render(
    <App load={createClient(fetch)} connect={connect} initial={initial} />,
  );
}
