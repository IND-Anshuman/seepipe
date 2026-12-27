import { render } from "preact";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "@fontsource-variable/atkinson-hyperlegible-mono/wght.css";
import "./style.css";
import { LiveApp } from "./LiveApp.tsx";

render(<LiveApp />, document.getElementById("app")!);
