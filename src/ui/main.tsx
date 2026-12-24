import { render } from "preact";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "@fontsource-variable/atkinson-hyperlegible-mono/wght.css";
import "./style.css";
import { App } from "./App.tsx";

render(<App />, document.getElementById("app")!);
