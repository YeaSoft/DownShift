import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { QueueWindow } from "./components/QueueWindow";
import "./styles.css";

const isQueueWindow = window.location.hash === "#queue";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isQueueWindow ? <QueueWindow /> : <App />}
  </React.StrictMode>
);
