import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import App from "./App";
import { QueueWindow } from "./components/QueueWindow";
import "./styles.css";

const isQueueWindow = getCurrentWebviewWindow().label === "queue";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isQueueWindow ? <QueueWindow /> : <App />}
  </React.StrictMode>
);
